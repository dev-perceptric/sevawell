"""Backups, health, the second sign-in step and signed notes."""

import base64
import contextlib
import io
import os
import secrets
import sqlite3
import tempfile
import time
from pathlib import Path
from unittest import mock

from fastapi import FastAPI, Request, Response

from web.server import backup, second, watch
from web.server.backup import BackupError, Backups, lock_up, restore, unlock
from web.server.settings import Settings
from web.server.store import Store
from web.tests.test_accounts import KEY, NOTE, PASSWORD, AccountCase
from web.tests.test_web import LiveServer


class Storage:
    """As much of S3 as a backup needs."""

    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.down = False
        self.app = FastAPI()

        @self.app.get("/{bucket}")
        @self.app.api_route("/{bucket}/{key:path}", methods=["GET", "PUT", "HEAD", "DELETE"])
        async def one(bucket: str, request: Request, key: str = ""):
            assert request.headers["authorization"].startswith("AWS4-HMAC-SHA256 Credential=id/")
            sent = await request.body()
            if self.down:
                return Response(status_code=403)
            if request.method == "PUT":
                self.files[key] = sent
                return Response(headers={"ETag": '"x"'})
            if request.method == "DELETE":
                self.files.pop(key, None)
                return Response(status_code=204)
            if not key:
                prefix = request.query_params["prefix"]
                found = "".join(f"<Contents><Key>{k}</Key><Size>{len(v)}</Size></Contents>" for k, v in self.files.items() if k.startswith(prefix))
                return Response(f"<ListBucketResult><IsTruncated>false</IsTruncated>{found}</ListBucketResult>", media_type="application/xml")
            if key not in self.files:
                return Response(status_code=404)
            return Response(self.files[key], headers={"ETag": '"x"'})


class BackupTests(AccountCase):
    def setUp(self) -> None:
        super().setUp()
        self.storage = Storage()
        server = LiveServer(self.storage.app)
        self.addCleanup(server.stop)
        self.settings = Settings(**{**self.base, "data_dir": self.folder, "data_key": KEY, "app_domain": "app.example.com",
                                    "backup_bucket": "notes", "backup_endpoint": server.url, "backup_id": "id", "backup_secret": "s"})
        self.ana = self.person()
        self.ana.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        self.backups = Backups(self.settings, self.app.state.store)

    def test_a_copy_goes_out_unreadable_and_comes_back_whole(self) -> None:
        name = self.backups.make()
        stored = self.storage.files[f"app.example.com/{name}"]
        for secret in (b"ana@example.com", b"knee", b"SQLite"):
            self.assertNotIn(secret, stored)
        self.assertEqual(self.backups.check(), {"accounts": 1, "notes": 1})
        self.assertEqual([p.name for p in Path(self.folder).glob(".backup-*")], [])

    def test_restore_on_another_server(self) -> None:
        self.backups.make()
        self.ana.put("/api/records/note/n2", json={"version": 0, "body": NOTE})
        with self.assertRaisesRegex(BackupError, "Stop it first"):
            restore(self.settings, "latest")
        with contextlib.ExitStack() as stack:
            other = Settings(**{**self.settings.__dict__, "data_dir": stack.enter_context(tempfile.TemporaryDirectory())})
            self.assertEqual(restore(other, "latest"), {"accounts": 1, "notes": 1})
            store = Store(other.data_dir, KEY)
            stack.callback(store.close)
            user = store.find_user("ana@example.com", PASSWORD)
            self.assertEqual(store.read_record(user, "note", "n1")["body"], NOTE)
            self.assertEqual(store._run("SELECT count(*) FROM sessions")[0][0], 0)
            # A damaged database must not stand in the way of putting a good one back.
            store.close()
            (Path(other.data_dir) / "sevawell.db").write_bytes(b"broken" * 1000)
            self.assertEqual(restore(other, "latest"), {"accounts": 1, "notes": 1})
            self.assertTrue(list(Path(other.data_dir).glob("sevawell.db.replaced-*")))

    def test_a_new_server_does_not_hide_the_good_copies(self) -> None:
        good = self.backups.make()
        with tempfile.TemporaryDirectory() as folder:
            new = Settings(**{**self.settings.__dict__, "data_dir": folder})
            store = Store(folder, KEY)
            empty, said = Backups(new, store), io.StringIO()
            empty.tick()
            self.assertEqual((empty.stored()[0]["name"], empty.late()), (good, False))
            with self.assertRaisesRegex(BackupError, "no accounts"):
                empty.make()
            store.close()
            with contextlib.redirect_stdout(said):
                self.assertEqual(backup.main(["now"], new), 0)
                self.assertEqual(list(self.storage.files), [f"app.example.com/{good}"])
                test = Settings(**{**new.__dict__, "app_domain": "test.example.com"})
                self.assertEqual(backup.main(["restore", "latest", "app.example.com"], test), 0)
            self.assertIn("1 accounts and 1 notes", said.getvalue())

    def test_old_copies_go_and_strange_files_stay(self) -> None:
        for name in ("app.example.com/2020-01-0{}T000000Z.sevawell".format(i) for i in range(1, 6)):
            self.storage.files[name] = b"x"
        self.storage.files |= {"app.example.com/photo.jpg": b"x", "other/2020-01-01T000000Z.sevawell": b"x"}
        name = self.backups.make()
        self.assertEqual(sorted(self.storage.files), sorted([
            f"app.example.com/{name}", "app.example.com/2020-01-05T000000Z.sevawell", "app.example.com/2020-01-04T000000Z.sevawell",
            "app.example.com/photo.jpg", "other/2020-01-01T000000Z.sevawell"]))

    def test_it_runs_by_itself_and_says_when_it_does_not(self) -> None:
        self.storage.down = True
        self.backups.tick()
        self.assertFalse(self.backups.late())
        later = time.time() + 2 * backup.DAY
        with mock.patch.object(backup.time, "time", return_value=later):
            self.assertTrue(self.backups.late())
            self.storage.down = False
            self.backups.tick()
            self.assertFalse(self.backups.late())
        self.assertEqual(len(self.storage.files), 1)
        with mock.patch.object(backup.time, "time", return_value=later + backup.RETRY + 1):
            self.backups.tick()
        self.assertIn("checked", self.backups.state())

    def test_a_damaged_copy_is_found(self) -> None:
        name = f"app.example.com/{self.backups.make()}"
        self.storage.files[name] = self.storage.files[name][:-1] + b"?"
        with self.assertRaisesRegex(BackupError, "damaged"):
            self.backups.check()
        self.assertTrue(self.backups.late())

    def test_pieces_cannot_be_cut_moved_or_opened_with_another_key(self) -> None:
        key = secrets.token_bytes(32)
        for size in (0, 1, backup.PIECE - 1, backup.PIECE, backup.PIECE * 2, backup.PIECE * 2 + 5):
            data, sealed, back = os.urandom(size), io.BytesIO(), io.BytesIO()
            lock_up(io.BytesIO(data), sealed, key)
            unlock(io.BytesIO(sealed.getvalue()), back, key)
            self.assertEqual(back.getvalue(), data)
        whole, head, piece = sealed.getvalue(), len(backup.MAGIC) + 16, backup.PIECE + 16
        swapped = whole[:head] + whole[head + piece:head + 2 * piece] + whole[head:head + piece] + whole[head + 2 * piece:]
        for bad, with_key in ((whole[:head + 2 * piece], key), (swapped, key), (whole, secrets.token_bytes(32)), (b"x" * 99, key)):
            with self.assertRaises(BackupError):
                unlock(io.BytesIO(bad), io.BytesIO(), with_key)

    def test_the_copy_before_an_update_needs_no_storage(self) -> None:
        plain = Settings(**{**self.base, "data_dir": self.folder, "data_key": KEY})
        said = io.StringIO()
        with contextlib.redirect_stdout(said), contextlib.redirect_stderr(said):
            self.assertEqual(backup.main(["snapshot"], plain), 0)
            self.assertEqual(backup.main(["check", "local"], plain), 0)
            self.assertEqual(backup.main(["now"], plain), 1)
            self.assertEqual(backup.main(["nonsense"], plain), 2)
        self.assertIn("1 accounts and 1 notes", said.getvalue())
        self.assertIn("no storage is set up", said.getvalue())


class WatchTests(AccountCase):
    def test_health_follows_the_database(self) -> None:
        client = self.person("")
        self.assertEqual(client.get("/healthz").status_code, 200)
        with mock.patch.object(self.app.state.store, "works", return_value=False), mock.patch.object(watch.time, "time", return_value=time.time() + 60):
            self.assertEqual(client.get("/healthz").status_code, 503)
            self.assertIn("database", client.get("/statusz").json()["problems"])
        self.app.state.store._db.execute("PRAGMA query_only=ON")
        self.assertFalse(self.app.state.store.works())
        self.app.state.store._db.execute("PRAGMA query_only=OFF")
        self.assertTrue(self.app.state.store.works())

    def test_ai_that_keeps_failing_is_a_problem_until_it_works(self) -> None:
        client = self.person()
        self.up.note_status = 401
        for times in range(3):
            self.assertNotIn("notes", client.get("/statusz").json()["problems"])
            self.note(client)
        self.assertIn("notes", client.get("/statusz").json()["problems"])
        self.up.note_status = 200
        self.note(client)
        self.assertNotIn("notes", client.get("/statusz").json()["problems"])

    def test_each_problem_is_told_once(self) -> None:
        told, hook = [], FastAPI()

        @hook.post("/")
        async def receive(request: Request):
            told.append((await request.json())["text"])

        server = LiveServer(hook)
        self.addCleanup(server.stop)
        seen = watch.Watch(Settings(alert_url=server.url), None, None)
        for _ in range(3):
            seen.failed("speech")
        seen.look()
        seen.look()
        seen.worked("speech")
        seen.look()
        self.assertEqual(len(told), 2)
        self.assertIn("AssemblyAI", told[0])
        self.assertIn("fixed", told[1])

    def test_a_broken_database_is_told_even_though_the_backup_stumbles(self) -> None:
        broken = mock.Mock()
        broken.tick.side_effect = sqlite3.DatabaseError
        seen = watch.Watch(Settings(), None, broken)
        with mock.patch.object(seen, "look") as look, mock.patch.object(seen._end, "wait", side_effect=[False, True]):
            seen._run()
        look.assert_called_once()

    def test_only_the_updater_hears_what_is_going_on(self) -> None:
        self.assertEqual(self.person("").get("/busyz").status_code, 404)

    def test_the_owner_sees_the_state_and_nobody_else(self) -> None:
        owner, other = self.person(), self.person("bo@example.com")
        self.assertEqual(owner.get("/api/owner/health").json()["backups"]["on"], False)
        self.assertEqual(other.get("/api/owner/health").status_code, 403)


class SecondStepTests(AccountCase):
    def code(self, secret: str, later: int = 0) -> str:
        return second.code_at(secret, int(time.time()) // 30 + later)

    def turn_on(self, client) -> tuple[str, list[str]]:
        made = client.post("/api/second/new").json()
        self.assertTrue(made["picture"].startswith("data:image/svg+xml"))
        self.assertEqual(client.post("/api/second/on", json={"code": "000"}).status_code, 403)
        return made["secret"], client.post("/api/second/on", json={"code": self.code(made["secret"])}).json()["codes"]

    def sign_in(self):
        client = self.person("")
        answer = client.post("/api/session", json={"email": "ana@example.com", "password": PASSWORD})
        return client, answer.json()

    def test_known_answers(self) -> None:
        # From RFC 6238, cut to six digits.
        secret = base64.b32encode(b"12345678901234567890").decode()
        for at, code in ((59, "287082"), (1111111109, "081804"), (20000000000, "353130")):
            self.assertEqual(second.code_at(secret, at // 30), code)

    def test_nobody_gets_in_with_the_first_step_alone(self) -> None:
        ana, old = self.person(), self.sign_in()[0]
        secret, _codes = self.turn_on(ana)
        self.assertEqual(ana.get("/api/records/note").status_code, 200)
        self.assertEqual(old.get("/api/records/note").status_code, 401)
        client, answer = self.sign_in()
        self.assertTrue(answer["second"])
        self.assertEqual(client.get("/api/records/note").status_code, 401)
        self.assertEqual(client.post("/api/second", json={"code": "12"}).status_code, 401)
        # The code that turned it on is used up.
        self.assertEqual(client.post("/api/second", json={"code": self.code(secret)}).status_code, 401)
        self.assertEqual(client.post("/api/second", json={"code": self.code(secret, 1)}).status_code, 200)
        self.assertEqual(client.get("/api/records/note").status_code, 200)
        self.assertEqual(self.person("").post("/api/second", json={"code": self.code(secret, 1)}).status_code, 410)

    def test_a_spare_code_works_once(self) -> None:
        _secret, codes = self.turn_on(self.person())
        for status in (200, 401):
            client, _answer = self.sign_in()
            self.assertEqual(client.post("/api/second", json={"code": codes[0].upper()}).status_code, status)
        client, _answer = self.sign_in()
        self.assertEqual(client.post("/api/second", json={"code": codes[1]}).status_code, 200)
        self.assertEqual(client.get("/api/second/state").json(), {"on": True, "spare": 6})
        self.assertEqual(client.post("/api/second/off", json={"code": "x"}).status_code, 403)
        self.assertEqual(client.post("/api/second/off", json={"code": codes[2]}).status_code, 200)
        self.assertNotIn("second", self.sign_in()[1])

    def test_guessing_is_slowed_down(self) -> None:
        self.turn_on(self.person())
        client, _answer = self.sign_in()
        codes = [client.post("/api/second", json={"code": "abc"}).status_code for _ in range(11)]
        self.assertEqual(codes, [401] * 10 + [429])

    def test_the_secret_is_saved_encrypted(self) -> None:
        secret, _codes = self.turn_on(self.person())
        for row in sqlite3.connect(Path(self.folder) / "sevawell.db").execute("SELECT body FROM second_steps"):
            self.assertNotIn(secret.encode(), row[0])


class SigningTests(AccountCase):
    BODY = {**NOTE, "reports": [{"id": "r1", "template_name": "SOAP", "content": "Knee better"}, {"id": "r2", "content": "Other"}]}

    def setUp(self) -> None:
        super().setUp()
        self.ana = self.person()
        self.ana.put("/api/records/note/n1", json={"version": 0, "body": self.BODY})

    def sign(self, **changes):
        return self.ana.post("/api/sign/n1", json={"report": "r1", "content": "Knee better", "name": "Ana Ruiz, PT", **changes})

    def save(self, edit, client=None):
        found = self.ana.get("/api/records/note/n1").json()
        edit(found["body"])
        return self.ana.put("/api/records/note/n1", json=found)

    def test_a_signed_note_stays_as_it_was(self) -> None:
        self.assertEqual(self.sign(content="Something else").status_code, 423)
        signed = self.sign().json()["body"]["reports"][0]
        self.assertEqual((signed["signed"]["name"], signed["signed"]["email"]), ("Ana Ruiz, PT", "ana@example.com"))
        self.assertEqual(self.sign().status_code, 423)
        for edit in (lambda b: b["reports"][0].update(content="Worse"), lambda b: b["reports"].pop(0), lambda b: b.pop("reports"),
                     lambda b: b["reports"][0].pop("signed"), lambda b: b["reports"][0]["addenda"].append({"text": "x"}),
                     lambda b: b["reports"].append(dict(b["reports"][0])), lambda b: b.update(reports="x")):
            self.assertEqual(self.save(edit).status_code, 423)
        self.assertEqual(self.ana.delete("/api/records/note/n1").status_code, 423)
        # The rest of the note is still theirs to change.
        self.assertEqual(self.save(lambda b: b["reports"][1].update(content="New") or b.update(summary="New")).status_code, 200)

    def test_nobody_can_make_up_a_signature(self) -> None:
        self.assertEqual(self.save(lambda b: b["reports"][0].update(signed={"name": "Dr. No"})).status_code, 423)
        body = {**NOTE, "reports": [{"id": "r1", "signed": {"name": "x"}}]}
        self.assertEqual(self.ana.put("/api/records/note/n9", json={"version": 0, "body": body}).status_code, 423)

    def test_addenda_are_added_below(self) -> None:
        def add(text):
            return self.ana.post("/api/addendum/n1", json={"report": "r1", "text": text, "name": "Ana Ruiz, PT"})

        self.assertEqual(add("Too early").status_code, 423)
        self.assertEqual(self.sign(name="   ").status_code, 422)
        self.sign()
        self.assertEqual(add("  ").status_code, 422)
        self.assertEqual(add("न" * 15_000).status_code, 200)
        add("First")
        found = add("Second").json()["body"]["reports"][0]
        self.assertEqual(([a["text"] for a in found["addenda"]][1:], found["content"]), (["First", "Second"], "Knee better"))
        other = self.person("bo@example.com")
        self.assertEqual(other.post("/api/addendum/n1", json={"report": "r1", "text": "x", "name": "Bo B"}).status_code, 423)
        actions = [row["action"] for row in self.ana.get("/api/account/access").json()["access"]]
        self.assertEqual((actions.count("note signed"), actions.count("addendum added")), (1, 3))

    def test_each_person_has_their_own_key_for_recordings(self) -> None:
        mine, theirs = (c.get("/api/recording-key").json()["key"] for c in (self.ana, self.person("bo@example.com")))
        self.assertEqual(len(base64.b64decode(mine)), 32)
        self.assertNotEqual(mine, theirs)
        self.assertEqual(self.person("").get("/api/recording-key").status_code, 401)
