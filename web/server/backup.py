"""A copy of everything that is saved, every day, kept away from this server.

The copy is encrypted here, with a key made from SEVAWELL_DATA_KEY, before it is sent to any storage that speaks
S3. So the storage company can read nothing, and a copy without that key is of no use to anybody, us included.

    python -m web.server.backup now        make a copy and send it
    python -m web.server.backup list       what is stored
    python -m web.server.backup check      fetch the newest one and prove that it opens
    python -m web.server.backup restore    put the newest one (or NAME, or "local") back. Stop Sevawell first
    python -m web.server.backup snapshot   a copy on this server only, made before every update
"""

import fcntl
import hmac
import json
import logging
import os
import re
import secrets
import shutil
import sqlite3
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from typing import BinaryIO, Iterator, Optional

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from web.server.settings import Settings, from_env
from web.server.store import FILE, Store, StoreError, key_bytes

log = logging.getLogger("sevawell.backup")
MAGIC = b"SEVAWELL-BACKUP-1\n"
PIECE = 1024 * 1024
DAY = 24 * 60 * 60
RETRY = 60 * 60
CHECK_EVERY = 7 * DAY
ALWAYS_KEEP = 3  # however old they are, so a long silence never ends with no copy at all
LOCAL = "before-update"
LOCAL_DAYS = 7
_NAME = re.compile(r"\d{4}-\d{2}-\d{2}T\d{6}Z\.sevawell")


class BackupError(Exception):
    """Holds a short reason, without anything from inside the notes."""


def _cipher(key: bytes, salt: bytes) -> AESGCM:
    return AESGCM(hmac.digest(key, b"backup" + salt, "sha256"))


def lock_up(source: BinaryIO, target: BinaryIO, key: bytes) -> None:
    """Encrypts in pieces. Each knows its place and whether it is the last, so a cut or shuffled file never opens."""
    salt = secrets.token_bytes(16)
    cipher = _cipher(key, salt)
    target.write(MAGIC + salt)
    piece, at = source.read(PIECE), 0
    while True:
        following = source.read(PIECE)
        target.write(cipher.encrypt(at.to_bytes(12, "big"), piece, b"more" if following else b"last"))
        if not following:
            return
        piece, at = following, at + 1


def unlock(source: BinaryIO, target: BinaryIO, key: bytes) -> None:
    if source.read(len(MAGIC)) != MAGIC:
        raise BackupError("this is not a Sevawell backup")
    cipher = _cipher(key, source.read(16))
    piece, at = source.read(PIECE + 16), 0
    while True:
        following = source.read(PIECE + 16)
        try:
            target.write(cipher.decrypt(at.to_bytes(12, "big"), piece, b"more" if following else b"last"))
        except InvalidTag as error:
            raise BackupError("it is damaged, or SEVAWELL_DATA_KEY is not the key it was made with") from error
        if not following:
            return
        piece, at = following, at + 1


@contextmanager
def _opened(path: Path) -> Iterator[sqlite3.Connection]:
    db = sqlite3.connect(path, isolation_level=None)
    try:
        yield db
    finally:
        db.close()


def copy_database(source: Path, target: Path) -> None:
    """A whole and consistent copy, while people go on working."""
    with _opened(source) as live, _opened(target) as copy:
        live.backup(copy)
        copy.execute("PRAGMA journal_mode=DELETE").fetchall()
        # Nobody should be signed in by putting an old copy back.
        copy.execute("DELETE FROM sessions")


def try_database(path: Path, data_key: str) -> dict:
    """Opens a copy the way the server would, and reads every note in it."""
    with _opened(path) as db:
        if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise BackupError("the database inside is damaged")
    try:
        store = Store(str(path.parent), data_key, name=path.name)
    except StoreError as error:
        raise BackupError("the database inside does not open") from error
    try:
        return store.read_everything()
    except InvalidTag as error:
        raise BackupError("a note inside does not open") from error
    finally:
        store.close()


class Backups:
    def __init__(self, settings: Settings, store: Store) -> None:
        self.settings, self.store = settings, store
        self.folder = Path(settings.data_dir)
        self.key = key_bytes(settings.data_key)
        self.prefix = f"{settings.app_domain or 'sevawell'}/"
        self._s3 = None

    @property
    def on(self) -> bool:
        s = self.settings
        return bool(s.backup_bucket and s.backup_id and s.backup_secret)

    # What happened last, kept in the database so that it survives a restart.

    def state(self) -> dict:
        return json.loads(self.store.secret("backups") or "{}")

    def _has_people(self) -> bool:
        """A new server has nothing to save, and its empty copy would stand in front of the good ones."""
        return self.store.has_people()

    def _remember(self, **changes) -> None:
        self.store.set_secret("backups", json.dumps({**self.state(), **changes}))

    def late(self) -> bool:
        """Whether somebody should look at it. A new server gets a day and a half for its first copy."""
        if not self.on or not self._has_people():
            return False
        state, now = self.state(), time.time()
        return bool(state.get("check_failed")) or now - (state.get("made") or state.get("waiting_since") or now) > 1.5 * DAY

    def tick(self) -> None:
        """Called every few minutes. Does what is due, and never raises."""
        self._drop_old_local()
        if not self.on or not self._has_people():
            return
        state, now = self.state(), time.time()
        if "waiting_since" not in state:
            self._remember(waiting_since=now)
        if now - state.get("tried", 0) < RETRY:
            return
        try:
            if now - state.get("made", 0) >= DAY:
                self._remember(tried=now)
                self.make()
            elif now - state.get("checked", 0) >= CHECK_EVERY:
                self._remember(tried=now)
                self.check()
        except Exception as error:  # The storage library has dozens of kinds, and all of them mean "try again later".
            log.error("The backup did not work: %s", error if isinstance(error, BackupError) else type(error).__name__)

    # The storage

    def _storage(self):
        if not self.on:
            raise BackupError("no storage is set up. Run install.sh again, or fill in SEVAWELL_BACKUP_* in web/.env")
        if not self._s3:
            import boto3
            from botocore.config import Config

            s = self.settings
            self._s3 = boto3.client(
                "s3", endpoint_url=s.backup_endpoint or None, region_name=s.backup_region,
                aws_access_key_id=s.backup_id, aws_secret_access_key=s.backup_secret,
                config=Config(signature_version="s3v4", s3={"addressing_style": "path"}, connect_timeout=20, read_timeout=120,
                              retries={"max_attempts": 4, "mode": "standard"},
                              # Not every company knows the newer checksums. The encryption already finds any change.
                              request_checksum_calculation="when_required", response_checksum_validation="when_required"))
        return self._s3

    def stored(self) -> list[dict]:
        """Newest first. Only names that we made: other files in the bucket are never touched."""
        found = []
        for page in self._storage().get_paginator("list_objects_v2").paginate(Bucket=self.settings.backup_bucket, Prefix=self.prefix):
            for one in page.get("Contents", []):
                name = one["Key"][len(self.prefix):]
                if _NAME.fullmatch(name):
                    found.append({"name": name, "size": one["Size"]})
        return sorted(found, key=lambda one: one["name"], reverse=True)

    # Making one

    @contextmanager
    def _room(self, copies: int) -> Iterator[Path]:
        """A private folder on the data disk. /tmp is memory, and a copy may not fit there."""
        for old in self.folder.glob(".backup-*"):
            if time.time() - old.stat().st_mtime > 6 * 60 * 60:
                shutil.rmtree(old, ignore_errors=True)
        size = (self.folder / FILE).stat().st_size
        if shutil.disk_usage(self.folder).free < size * copies + 1_000_000_000:
            raise BackupError("there is not enough free disk")
        with tempfile.TemporaryDirectory(dir=self.folder, prefix=".backup-") as room:
            yield Path(room)

    def _sealed_copy(self, room: Path) -> Path:
        plain, sealed = room / "copy.db", room / "copy.sevawell"
        copy_database(self.folder / FILE, plain)
        with plain.open("rb") as source, sealed.open("wb") as target:
            lock_up(source, target, self.key)
            target.flush()
            os.fsync(target.fileno())
        plain.unlink()
        return sealed

    def make(self) -> str:
        s3, bucket = self._storage(), self.settings.backup_bucket
        if not self._has_people():
            raise BackupError("there are no accounts here yet, so there is nothing to save. To put a backup back, run restore")
        name = time.strftime("%Y-%m-%dT%H%M%SZ.sevawell", time.gmtime())
        with self._room(2) as room:
            sealed = self._sealed_copy(room)
            size = sealed.stat().st_size
            s3.upload_file(str(sealed), bucket, self.prefix + name)
        if s3.head_object(Bucket=bucket, Key=self.prefix + name)["ContentLength"] != size:
            raise BackupError("the storage kept only part of it")
        self._remember(made=time.time(), name=name, size=size)
        self._drop_old(name)
        return name

    def _drop_old(self, newest: str) -> None:
        """Deleted notes must not live on in old copies for good."""
        oldest = time.strftime("%Y-%m-%dT%H%M%SZ", time.gmtime(time.time() - self.settings.backup_days * DAY))
        for one in self.stored()[ALWAYS_KEEP:]:
            if one["name"] < oldest and one["name"] != newest:
                self._storage().delete_object(Bucket=self.settings.backup_bucket, Key=self.prefix + one["name"])

    def try_storage(self) -> None:
        """Writes a small file there and removes it again."""
        place = {"Bucket": self.settings.backup_bucket, "Key": self.prefix + "test.txt"}
        self._storage().put_object(**place, Body=b"Sevawell can write here.")
        self._storage().delete_object(**place)

    # Opening one

    def _fetch(self, name: str, room: Path) -> Path:
        plain = room / "restored.db"
        if name == "local":
            copies = sorted((self.folder / LOCAL).glob("*.sevawell"))
            if not copies:
                raise BackupError("there is no copy on this server")
            sealed = copies[-1]
        else:
            if name == "latest":
                stored = self.stored()
                if not stored:
                    raise BackupError("nothing is stored yet")
                name = stored[0]["name"]
            if not _NAME.fullmatch(name):
                raise BackupError("that is not the name of a backup. Run list to see them")
            sealed = room / "fetched.sevawell"
            self._storage().download_file(self.settings.backup_bucket, self.prefix + name, str(sealed))
        with sealed.open("rb") as source, plain.open("wb") as target:
            unlock(source, target, self.key)
        return plain

    def check(self, name: str = "latest") -> dict:
        """The practice run of a restore: everything but putting it in place."""
        try:
            with self._room(3) as room:
                found = try_database(self._fetch(name, room), self.settings.data_key)
        except BackupError:
            self._remember(check_failed=True)
            raise
        self._remember(checked=time.time(), check_failed=False)
        return found

    def snapshot(self) -> Path:
        folder = self.folder / LOCAL
        folder.mkdir(mode=0o700, exist_ok=True)
        with self._room(2) as room:
            target = folder / time.strftime("%Y-%m-%dT%H%M%SZ.sevawell", time.gmtime())
            self._sealed_copy(room).replace(target)
        for old in sorted(folder.glob("*.sevawell"))[:-2]:
            old.unlink()
        return target

    def _drop_old_local(self) -> None:
        for old in (self.folder / LOCAL).glob("*.sevawell"):
            if time.time() - old.stat().st_mtime > LOCAL_DAYS * DAY:
                old.unlink(missing_ok=True)


def hold(folder: str, alone: bool = False) -> BinaryIO:
    """The running server holds this, so that nobody can swap the database under it."""
    held = open(Path(folder) / ".running", "wb")
    try:
        fcntl.flock(held, (fcntl.LOCK_EX if alone else fcntl.LOCK_SH) | fcntl.LOCK_NB)
    except OSError as error:
        held.close()
        raise BackupError("Sevawell is running. Stop it first: docker compose -f compose.yaml stop" if alone
                          else "a backup is being put back right now") from error
    return held


def restore(settings: Settings, name: str, address: str = "") -> dict:
    """Puts a copy in place of what is there now, which is kept beside it. `address` is the server it came from, if not this one."""
    folder = Path(settings.data_dir)
    with hold(settings.data_dir, alone=True):
        # An empty server has no database yet. Opening a store makes one, and the copy takes its place.
        store = Store(settings.data_dir, settings.data_key) if not _unreadable(folder, settings) else None
        try:
            backups = Backups(settings, store) if store else _WithoutStore(settings)
            if address:
                backups.prefix = f"{address}/"
            with tempfile.TemporaryDirectory(dir=folder, prefix=".backup-") as room:
                plain = backups._fetch(name, Path(room))
                found = try_database(plain, settings.data_key)
                if not found["accounts"]:
                    raise BackupError("that copy is empty, so nothing was changed. Run list, then restore an older one by its name")
                if store:
                    store.close()
                    store = None
                aside = time.strftime("%Y%m%d%H%M%S", time.gmtime())
                for end in ("", "-wal", "-shm"):
                    old = folder / f"{FILE}{end}"
                    if old.exists():
                        old.replace(folder / f"{FILE}.replaced-{aside}{end}")
                plain.chmod(0o600)
                plain.replace(folder / FILE)
        finally:
            if store:
                store.close()
    return found


def _unreadable(folder: Path, settings: Settings) -> bool:
    """A damaged database is a good reason to restore, so it must not stand in the way."""
    try:
        Store(str(folder), settings.data_key).close()
        return False
    except (StoreError, sqlite3.Error):
        return True


class _WithoutStore(Backups):
    """Fetching needs only the storage."""

    def __init__(self, settings: Settings) -> None:
        super().__init__(settings, None)  # type: ignore[arg-type]


def main(arguments: list[str], settings: Optional[Settings] = None) -> int:
    settings = settings or from_env()
    command, name, address = (arguments + ["", "", ""])[:3]
    if command not in ("now", "list", "check", "restore", "snapshot") or len(arguments) > (3 if command == "restore" else 2):
        print(__doc__)
        return 2
    try:
        if not settings.accounts_on:
            raise BackupError("accounts are off on this server, so nothing is saved")
        if command == "restore":
            found = restore(settings, name or "latest", address)
            print(f"Put back: {found['accounts']} accounts and {found['notes']} notes. Start Sevawell again. "
                  f"What was there before is in {FILE}.replaced-…; delete it once everything looks right.")
            return 0
        store = Store(settings.data_dir, settings.data_key)
        try:
            backups = Backups(settings, store)
            if command == "now":
                backups.try_storage()
                if store.has_people():
                    print(f"Stored {backups.make()}")
                    found = backups.check()
                    print(f"It opens: {found['accounts']} accounts and {found['notes']} notes")
                else:
                    print("The storage works. There are no accounts here yet, so nothing was saved. "
                          "If this server replaces another one, run restore now")
            elif command == "list":
                for one in backups.stored():
                    print(f"{one['name']}  {one['size'] / 1_000_000:.1f} MB")
            elif command == "check":
                found = backups.check(name or "latest")
                print(f"It opens: {found['accounts']} accounts and {found['notes']} notes")
            else:
                print(f"Copied to {backups.snapshot()}")
        finally:
            store.close()
        return 0
    except Exception as error:
        print(f"Backup problem: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
