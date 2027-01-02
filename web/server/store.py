"""Accounts and saved notes, in one SQLite file on the server.

Every note is encrypted before it is written, with a key that lives in .env and
not beside the file, so a copy of the file alone shows nobody's notes. Each row
is tied to its owner: a row moved to another account no longer opens.
"""

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
from pathlib import Path
from typing import Iterator, Optional

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from web.server.signing import Locked, signed_reports, unchanged

FILE = "sevawell.db"
SESSION_SECONDS = 12 * 60 * 60
IDLE_SECONDS = 60 * 60
KINDS = ("note", "doc")
MAX_RECORDS = 20_000
MAX_BYTES = 50_000_000  # the notes of one account
MAX_FILE = 5_000_000_000  # everybody together, because other apps share the disk
_ID = re.compile(r"[A-Za-z0-9_.-]{1,100}")
# The list of notes shows titles and summaries, so it leaves the long parts out.
_LONG = ("transcript", "diarised_text", "reports")

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  password TEXT NOT NULL, accepted REAL NOT NULL, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created REAL NOT NULL, seen REAL NOT NULL);
CREATE TABLE IF NOT EXISTS records (
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, id TEXT NOT NULL,
  version INTEGER NOT NULL, updated REAL NOT NULL, body BLOB NOT NULL, PRIMARY KEY (user, kind, id));
CREATE TABLE IF NOT EXISTS access (
  at REAL NOT NULL, user TEXT NOT NULL, action TEXT NOT NULL, record TEXT NOT NULL, address TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS booking_pages (
  user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, slug TEXT NOT NULL UNIQUE, body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts REAL NOT NULL, ends REAL NOT NULL, changed REAL NOT NULL, pending INTEGER NOT NULL, body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS second_steps (
  user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, name));
CREATE INDEX IF NOT EXISTS access_by_user ON access (user, at);
"""


class StoreError(Exception):
    """The saved data cannot be opened. The message is for whoever runs the server."""


class Conflict(Exception):
    """The record was changed somewhere else first."""


# Each hash needs 32 MB of memory for a moment, so only a few run at once.
_hashing = threading.BoundedSemaphore(3)


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    salt = salt or secrets.token_bytes(16)
    with _hashing:
        digest = hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=64 * 1024 * 1024, dklen=32)
    return f"{salt.hex()}${digest.hex()}"


def password_matches(password: str, saved: str) -> bool:
    return hmac.compare_digest(hash_password(password, bytes.fromhex(saved.partition("$")[0])), saved)


_NOBODY = hash_password(secrets.token_hex(16))


def clean_email(email: str) -> str:
    return email.strip().lower()


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def key_bytes(key: str) -> bytes:
    try:
        raw = base64.b64decode(key, validate=True)
    except ValueError:
        raw = b""
    if len(raw) != 32:
        raise StoreError("SEVAWELL_DATA_KEY must be 32 bytes in base64. install.sh makes one.")
    return raw


class Store:
    def __init__(self, folder: str, key: str, new_daily: int = 50, name: str = FILE) -> None:
        self._new_daily = new_daily
        raw = key_bytes(key)
        self._cipher = AESGCM(raw)
        self._tag_key = hmac.digest(raw, b"counts", "sha256")
        self._lock = threading.RLock()
        path = Path(folder) / name
        try:
            self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
            path.chmod(0o600)
            # secure_delete writes zeros over what is deleted.
            self._db.executescript(
                "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000;" + SCHEMA)
        except (sqlite3.Error, OSError) as error:
            raise StoreError(f"{path} cannot be opened: {error}") from error
        self._check_key()
        self._keep_owner()

    def close(self) -> None:
        self._db.close()

    def _check_key(self) -> None:
        with self._lock:
            row = self._db.execute("SELECT value FROM meta WHERE name='key'").fetchone()
            if not row:
                self._db.execute("INSERT INTO meta VALUES ('key', ?)", (self._seal("key", {"ok": True}),))
                return
        try:
            self._open("key", row[0])
        except InvalidTag as error:
            raise StoreError(
                "SEVAWELL_DATA_KEY is not the key these notes were saved with. Put the old key back in web/.env.") from error

    def _seal(self, place: str, body: dict) -> bytes:
        nonce = secrets.token_bytes(12)
        return nonce + self._cipher.encrypt(nonce, json.dumps(body, ensure_ascii=False).encode(), place.encode())

    def _open(self, place: str, sealed: bytes) -> dict:
        return json.loads(self._cipher.decrypt(sealed[:12], sealed[12:], place.encode()))

    def _run(self, sql: str, values: tuple = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self._db.execute(sql, values).fetchall()

    def note_access(self, user: str, action: str, record: str = "", address: str = "") -> None:
        self._run("INSERT INTO access VALUES (?, ?, ?, ?, ?)", (time.time(), user, action, record, address))

    def recent_access(self, user: str, limit: int = 200) -> list[dict]:
        rows = self._run("SELECT at, action, record, address FROM access WHERE user=? ORDER BY at DESC LIMIT ?", (user, limit))
        return [dict(zip(("at", "action", "record", "address"), row)) for row in rows]

    def tag(self, name: str) -> str:
        """A fingerprint that only this server can make."""
        return hmac.new(self._tag_key, name.encode(), "sha256").hexdigest()

    def take(self, limits: dict[str, int]) -> Optional[str]:
        """Counts one more of each name today. If one is full, counts nothing and returns its name.
        On disk, so that neither a restart nor deleting an account starts the day again."""
        today = time.strftime("%Y-%m-%d", time.gmtime())
        # Names can hold an email address, so only a fingerprint is saved.
        tags = {name: self.tag(name) for name in limits}
        with self._lock:
            for name, most in limits.items():
                found = self._run("SELECT n FROM counts WHERE day=? AND name=?", (today, tags[name]))
                if (found[0][0] if found else 0) >= most:
                    return name
            self._run("DELETE FROM counts WHERE day<>?", (today,))
            for tag in tags.values():
                self._run("INSERT INTO counts VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET n=n+1", (today, tag))
        return None

    def give_back(self, names: list[str]) -> None:
        """Takes one off again, for something that did not happen after all."""
        today = time.strftime("%Y-%m-%d", time.gmtime())
        for name in names:
            self._run("UPDATE counts SET n=n-1 WHERE day=? AND name=? AND n>0", (today, self.tag(name)))

    # For the watch and the backups

    def works(self) -> bool:
        """Saves one value and reads it back. A full or broken disk says no."""
        try:
            with self._lock:
                self._run("INSERT OR REPLACE INTO meta VALUES ('works', ?)", (self._seal("works", {"ok": True}),))
                return self._open("works", self._run("SELECT value FROM meta WHERE name='works'")[0][0]) == {"ok": True}
        except (sqlite3.Error, InvalidTag, IndexError):
            return False

    def nearly_full(self) -> bool:
        try:
            return self._size() > MAX_FILE * 0.8
        except sqlite3.Error:
            return True

    def read_everything(self) -> dict:
        """Opens every note once. InvalidTag means that one of them is damaged."""
        notes = 0
        for user, kind, record in self._run("SELECT user, kind, id FROM records"):
            self.read_record(user, kind, record)
            notes += kind == "note"
        return {"accounts": self._run("SELECT count(*) FROM users")[0][0], "notes": notes}

    def has_people(self) -> bool:
        return bool(self._run("SELECT 1 FROM users LIMIT 1"))

    # The second sign-in step

    def second_step(self, user: str) -> Optional[dict]:
        rows = self._run("SELECT body FROM second_steps WHERE user=?", (user,))
        return self._open(f"{user}/second step", rows[0][0]) if rows else None

    def set_second_step(self, user: str, body: Optional[dict]) -> None:
        if body:
            self._run("INSERT OR REPLACE INTO second_steps VALUES (?, ?)", (user, self._seal(f"{user}/second step", body)))
        else:
            self._run("DELETE FROM second_steps WHERE user=?", (user,))

    def end_other_sessions(self, user: str, token: str) -> None:
        self._run("DELETE FROM sessions WHERE user=? AND token<>?", (user, _token_hash(token)))

    def recording_key(self, user: str) -> str:
        """Locks the copy of a recording on somebody's own device, so only a signed-in page can open it."""
        return base64.b64encode(hmac.digest(self._tag_key, f"recordings {user}".encode(), "sha256")).decode()

    # Accounts

    def _keep_owner(self) -> None:
        """The first account belongs to whoever set the server up. It is written down once, so deleting that
        account never hands the server to the next person."""
        self._run("INSERT OR IGNORE INTO meta SELECT 'owner', id FROM users ORDER BY created, id LIMIT 1")

    def is_owner(self, user: str) -> bool:
        rows = self._run("SELECT value FROM meta WHERE name='owner'")
        return bool(rows) and rows[0][0] == user

    def secret(self, name: str) -> str:
        rows = self._run("SELECT value FROM meta WHERE name=?", (f"secret {name}",))
        return self._open(f"secret {name}", rows[0][0])["value"] if rows else ""

    def set_secret(self, name: str, value: str) -> None:
        name = f"secret {name}"
        if value:
            self._run("INSERT OR REPLACE INTO meta VALUES (?, ?)", (name, self._seal(name, {"value": value})))
        else:
            self._run("DELETE FROM meta WHERE name=?", (name,))

    def has_account(self, email: str) -> bool:
        return bool(self._run("SELECT 1 FROM users WHERE email=?", (clean_email(email),)))

    def email_user(self, email: str, expected: str = "", address: str = "") -> Optional[str]:
        """The account of somebody who just proved this email is theirs. Makes one the first time, unless an
        account is `expected` or too many people joined today."""
        email, now = clean_email(email), time.time()
        with self._lock:
            rows = self._run("SELECT id, password FROM users WHERE email=?", (email,))
            if expected and (not rows or rows[0][0] != expected):
                return None
            if rows:
                user, password = rows[0]
                if password:
                    # Nobody checked the email of whoever chose this password, so it and its sign-ins stop working.
                    self._run("UPDATE users SET password='' WHERE id=?", (user,))
                    self._run("DELETE FROM sessions WHERE user=?", (user,))
                return user
            # The last part of the room is kept for people who already have notes here.
            if self._size() > MAX_FILE * 0.8 or self.take({"new accounts": self._new_daily, f"new accounts from {address}": 10}):
                return None
            user = secrets.token_hex(12)
            self._run("INSERT INTO users VALUES (?, ?, ?, '', ?, ?)", (user, email, email.partition("@")[0], now, now))
            self._keep_owner()
            self.note_access(user, "account created", address=address)
            return user

    def create_user(self, email: str, name: str, password: str) -> Optional[str]:
        """The new account's id, or None if the email already has one."""
        user, now = secrets.token_hex(12), time.time()
        saved = hash_password(password)
        try:
            self._run("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)", (user, clean_email(email), name.strip(), saved, now, now))
        except sqlite3.IntegrityError:
            return None
        self._keep_owner()
        return user

    def find_user(self, email: str, password: str) -> Optional[str]:
        rows = self._run("SELECT id, password FROM users WHERE email=?", (clean_email(email),))
        # An unknown email takes as long as a wrong password, so neither gives the other away.
        matches = password_matches(password, rows[0][1] if rows else _NOBODY)
        return rows[0][0] if rows and matches else None

    def check_password(self, user: str, password: str) -> bool:
        rows = self._run("SELECT password FROM users WHERE id=?", (user,))
        return bool(rows) and password_matches(password, rows[0][0])

    def set_password(self, user: str, password: str) -> None:
        """Also signs the account out everywhere."""
        saved = hash_password(password)
        with self._lock:
            self._run("UPDATE users SET password=? WHERE id=?", (saved, user))
            self._run("DELETE FROM sessions WHERE user=?", (user,))

    def delete_user(self, user: str) -> None:
        with self._lock:
            self._run("DELETE FROM users WHERE id=?", (user,))
            self._run("DELETE FROM access WHERE user=?", (user,))
            self.set_secret(f"calendar {user}", "")
            # Without this, deleted notes would wait in the write-ahead file.
            self._run("PRAGMA wal_checkpoint(TRUNCATE)")

    # Signed-in browsers. Only a hash of each token is kept.

    def start_session(self, user: str) -> str:
        token, now = secrets.token_urlsafe(32), time.time()
        with self._lock:
            self._run("DELETE FROM sessions WHERE created < ? OR seen < ?", (now - SESSION_SECONDS, now - IDLE_SECONDS))
            self._run("INSERT INTO sessions VALUES (?, ?, ?, ?)", (_token_hash(token), user, now, now))
        return token

    def session_user(self, token: str) -> Optional[dict]:
        if not token:
            return None
        now, hashed = time.time(), _token_hash(token)
        rows = self._run(
            "SELECT u.id, u.email, u.name, s.seen FROM sessions s JOIN users u ON u.id = s.user "
            "WHERE s.token=? AND s.created >= ? AND s.seen >= ?", (hashed, now - SESSION_SECONDS, now - IDLE_SECONDS))
        if not rows:
            return None
        if now - rows[0][3] > 30:
            self._run("UPDATE sessions SET seen=? WHERE token=?", (now, hashed))
        return dict(zip(("id", "email", "name"), rows[0]))

    def end_session(self, token: str) -> None:
        self._run("DELETE FROM sessions WHERE token=?", (_token_hash(token),))

    # Online booking. Patients have no account: a booking opens with its token, and only a hash of that is kept.

    def booking_page(self, user: str = "", slug: str = "") -> Optional[dict]:
        rows = self._run("SELECT user, slug, body FROM booking_pages WHERE " + ("user=?" if user else "slug=?"), (user or slug,))
        return {"user": rows[0][0], "slug": rows[0][1], "body": self._open(f"{rows[0][0]}/booking page", rows[0][2])} if rows else None

    def save_booking_page(self, user: str, slug: str, body: dict) -> None:
        """Keeps the first slug, so a link that was shared goes on working."""
        self._run("INSERT INTO booking_pages VALUES (?, ?, ?) ON CONFLICT (user) DO UPDATE SET body=excluded.body",
                  (user, slug, self._seal(f"{user}/booking page", body)))

    def add_booking(self, user: str, token: str, starts: float, ends: float, body: dict) -> str:
        """Pending until change_booking says that it is in the calendar."""
        booking, now = secrets.token_hex(12), time.time()
        with self._lock:
            # A visit that is over is in the calendar and in its note, so this copy has no more use.
            self._run("DELETE FROM bookings WHERE ends < ?", (now - 7 * 24 * 60 * 60,))
            if self._size() > MAX_FILE:
                raise ValueError("Sevawell has run out of room.")
            self._run("INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
                      (booking, _token_hash(token), user, starts, ends, now, self._seal(f"{user}/booking/{booking}", body)))
        return booking

    def find_booking(self, token: str) -> Optional[dict]:
        rows = self._run("SELECT id, user, starts, ends, body FROM bookings WHERE token=?", (_token_hash(token),))
        if not rows:
            return None
        found = dict(zip(("id", "user", "starts", "ends"), rows[0]))
        return {**found, "body": self._open(f"{found['user']}/booking/{found['id']}", rows[0][4])}

    def change_booking(self, user: str, booking: str, starts: float, ends: float, body: dict, pending: bool = False) -> None:
        self._run("UPDATE bookings SET starts=?, ends=?, changed=?, pending=?, body=? WHERE id=?",
                  (starts, ends, time.time(), pending, self._seal(f"{user}/booking/{booking}", body), booking))

    def delete_booking(self, booking: str) -> None:
        self._run("DELETE FROM bookings WHERE id=?", (booking,))

    def just_booked(self, user: str, since: float) -> list[tuple[float, float]]:
        """Times that the calendar may not show as busy yet."""
        return self._run("SELECT starts, ends FROM bookings WHERE user=? AND (changed > ? OR pending)", (user, since))

    def pending_bookings(self) -> list[dict]:
        rows = self._run("SELECT id, user, body FROM bookings WHERE pending AND starts > ?", (time.time(),))
        return [self._open(f"{user}/booking/{booking}", body) for booking, user, body in rows]

    # Records

    def _size(self) -> int:
        pages, free, size = (self._run(f"PRAGMA {name}")[0][0] for name in ("page_count", "freelist_count", "page_size"))
        return (pages - free) * size  # Deleted notes leave pages behind, which are used again.

    @staticmethod
    def valid(kind: str, record: str) -> bool:
        return kind in KINDS and bool(_ID.fullmatch(record))

    def list_records(self, user: str, kind: str, full: bool = False) -> Iterator[dict]:
        """One at a time, so a large account never sits in memory as a whole."""
        for (record,) in self._run("SELECT id FROM records WHERE user=? AND kind=? ORDER BY updated DESC", (user, kind)):
            found = self.read_record(user, kind, record)
            if found:
                if not full:
                    found["body"] = {k: v for k, v in found["body"].items() if k not in _LONG}
                yield found

    def read_record(self, user: str, kind: str, record: str) -> Optional[dict]:
        rows = self._run("SELECT version, body FROM records WHERE user=? AND kind=? AND id=?", (user, kind, record))
        return {"id": record, "version": rows[0][0], "body": self._open(f"{user}/{kind}/{record}", rows[0][1])} if rows else None

    def change_signed(self, user: str, record: str, edit) -> dict:
        """Signing and addenda, the only changes that a signed note still takes. Returns the record."""
        with self._lock:
            found = self.read_record(user, "note", record)
            if not found:
                raise Locked("That note isn’t here any more.")
            edit(found["body"])
            found["version"] = self.write_record(user, "note", record, found["version"], found["body"], ours=True)
            return found

    def write_record(self, user: str, kind: str, record: str, version: int, body: dict, ours: bool = False) -> int:
        """Saves over `version` (0 for a new record) and returns the new version."""
        sealed, now = self._seal(f"{user}/{kind}/{record}", body), time.time()
        with self._lock:
            if kind == "note" and not ours:
                before = self.read_record(user, kind, record)
                if before and before["version"] != version:
                    raise Conflict
                unchanged(before and before["body"], body)
            used = self._run("SELECT coalesce(sum(length(body)), 0) FROM records WHERE user=? AND NOT (kind=? AND id=?)",
                             (user, kind, record))[0][0]
            if used + len(sealed) > MAX_BYTES:
                raise ValueError("This account is full. Delete some notes to make room.")
            if self._size() > MAX_FILE:
                raise ValueError("Sevawell has run out of room. Please tell the person who runs it.")
            if version:
                saved = self._run("UPDATE records SET version=version+1, updated=?, body=? "
                                  "WHERE user=? AND kind=? AND id=? AND version=? RETURNING version",
                                  (now, sealed, user, kind, record, version))
                if not saved:
                    raise Conflict
                return saved[0][0]
            if self._run("SELECT count(*) FROM records WHERE user=?", (user,))[0][0] >= MAX_RECORDS:
                raise ValueError("This account is full.")
            try:
                self._run("INSERT INTO records VALUES (?, ?, ?, 1, ?, ?)", (user, kind, record, now, sealed))
            except sqlite3.IntegrityError as error:
                raise Conflict from error
            return 1

    def delete_record(self, user: str, kind: str, record: str) -> bool:
        with self._lock:
            found = self.read_record(user, kind, record) if kind == "note" else None
            if found and signed_reports(found["body"]):
                raise Locked("This note is signed, so it can’t be deleted.")
            gone = self._run("DELETE FROM records WHERE user=? AND kind=? AND id=? RETURNING id", (user, kind, record))
            self._run("PRAGMA wal_checkpoint(TRUNCATE)")
        return bool(gone)


def main(arguments: list[str]) -> int:
    """python -m web.server.store reset-password EMAIL, for somebody who forgot theirs.
    python -m web.server.store change-email OLD NEW, for somebody who can't get their codes.
    python -m web.server.store make-owner EMAIL, for somebody who should run Sevawell from their account page.
    python -m web.server.store second-step-off EMAIL, for somebody who lost their phone and their spare codes.
    python -m web.server.store codes-off, to go back to passwords. Restart the server after it."""
    if (arguments[:1], len(arguments)) not in ((["reset-password"], 2), (["make-owner"], 2), (["second-step-off"], 2), (["change-email"], 3), (["codes-off"], 1)):
        print("Usage: python -m web.server.store reset-password EMAIL | make-owner EMAIL | second-step-off EMAIL | change-email OLD NEW | codes-off")
        return 2
    store = Store(os.environ.get("SEVAWELL_DATA_DIR", ""), os.environ.get("SEVAWELL_DATA_KEY", ""))
    if arguments[0] == "codes-off":
        store.set_secret("claritia", "")
        print("The Claritia key is gone. Now run: docker compose -f compose.yaml restart sevawell\nThen reset each password.")
        return 0
    rows = store._run("SELECT id FROM users WHERE email=?", (clean_email(arguments[1]),))
    if not rows:
        print("No account has that email.")
        return 1
    if arguments[0] == "make-owner":
        store._run("INSERT OR REPLACE INTO meta VALUES ('owner', ?)", rows[0])
        print("Done. They can connect Claritia on their account page.")
        return 0
    if arguments[0] == "second-step-off":
        store.set_second_step(rows[0][0], None)
        store._run("DELETE FROM sessions WHERE user=?", (rows[0][0],))
        store.note_access(rows[0][0], "second step turned off on the server")
        print("Done. They can sign in without the second step, and should turn it on again.")
        return 0
    if arguments[0] == "change-email":
        if store.has_account(arguments[2]):
            print("Another account has the new email.")
            return 1
        store._run("UPDATE users SET email=? WHERE id=?", (clean_email(arguments[2]), rows[0][0]))
        store._run("DELETE FROM sessions WHERE user=?", (rows[0][0],))
        store.note_access(rows[0][0], "email changed on the server")
        print("Changed. They can sign in with the new email.")
        return 0
    password = secrets.token_urlsafe(12)
    store.set_password(rows[0][0], password)
    store.note_access(rows[0][0], "password reset on the server")
    print(f"New password: {password}\nSign in with it, then choose your own under Account.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
