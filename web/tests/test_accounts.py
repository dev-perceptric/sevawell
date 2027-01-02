"""Accounts and saved notes. Run with the other web tests."""

import base64
import contextlib
import io
import json
import re
import secrets
import time
import tempfile
from pathlib import Path
from unittest import mock

from starlette.testclient import TestClient

from web.server import store as storage
from web.server.app import create_app
from web.server.settings import Settings
from web.server.store import Store, StoreError
from web.tests.test_web import NO_SITE, TRANSCRIPT, ServerCase

PASSWORD = "a long enough password"
KEY = base64.b64encode(secrets.token_bytes(32)).decode()
NOTE = {"session_info": {"name": "Knee"}, "summary": "Short", "transcript": "She said her knee hurts", "reports": [1]}


class AccountCase(ServerCase):
    def setUp(self) -> None:
        super().setUp()
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name
        self.base["assemblyai_token_url"] = self.base["assemblyai_url"]
        self.app = self.make_app()

    def make_app(self, **changes):
        app = create_app(Settings(**{**self.base, "data_dir": self.folder, "data_key": KEY, **changes}), NO_SITE)
        self.addCleanup(app.state.store.close)
        return app

    def person(self, email: str = "ana@example.com", app=None) -> TestClient:
        app = app or self.app
        client = TestClient(app)
        if hasattr(app.state, "portal"):
            # Everybody shares one event loop, as on the server: the connections to the AI belong to it.
            client.portal = app.state.portal
        else:
            client.__enter__()
            self.addCleanup(client.__exit__, None, None, None)
            app.state.portal = client.portal
        if email:
            self.assertEqual(self.join(client, email=email).status_code, 200)
        return client

    @staticmethod
    def join(client, **changes):
        return client.post("/api/account", json={"code": "open sesame", "name": "Ana", "email": "ana@example.com",
                                                 "password": PASSWORD, "accepted": True, **changes})


class AccountTests(AccountCase):
    def test_without_a_key_there_are_no_accounts(self) -> None:
        client = self.client(unlock=False)
        self.assertEqual(client.get("/api/me").json(), {"accounts": False, "codes": False, "owner": False,
                                                     "calendar": {"on": False, "owner": False}, "runs": False, "user": None, "notes": True, "speech": True})
        self.assertEqual(self.join(client).status_code, 503)
        self.assertEqual(client.get("/api/records/note").status_code, 503)

    def test_joining_needs_the_code_and_the_promise(self) -> None:
        client = self.person("")
        for changes, code in (({"code": "wrong"}, 401), ({"accepted": False}, 400), ({"password": "short"}, 422),
                              ({"email": "no"}, 422)):
            self.assertEqual(self.join(client, **changes).status_code, code)
        self.assertIsNone(client.get("/api/me").json()["user"])
        self.assertEqual(self.join(client, email=" Ana@Example.com ").status_code, 200)
        self.assertEqual(client.get("/api/me").json()["user"], {"id": mock.ANY, "name": "Ana", "email": "ana@example.com"})
        self.assertEqual(self.join(client).status_code, 409)

    def test_signing_in_and_out(self) -> None:
        self.person()
        client = self.person("")
        self.assertEqual(client.post("/api/session", json={"email": "ana@example.com", "password": "nope"}).status_code, 401)
        answer = client.post("/api/session", json={"email": "ANA@example.com", "password": PASSWORD})
        self.assertEqual(answer.status_code, 200)
        cookie = answer.headers["set-cookie"].lower()
        self.assertTrue("httponly" in cookie and "samesite=strict" in cookie)
        self.assertEqual(client.get("/api/records/note").status_code, 200)
        token = client.cookies["sevawell_session"]
        client.delete("/api/session")
        self.assertEqual(client.get("/api/records/note", headers={"cookie": f"sevawell_session={token}"}).status_code, 401)

    def test_guessing_is_slowed_down(self) -> None:
        self.person()
        client = self.person("")
        with mock.patch.object(storage, "password_matches", return_value=False):
            codes = [client.post("/api/session", json={"email": "ana@example.com", "password": "x"}).status_code for _ in range(11)]
        self.assertEqual(codes, [401] * 10 + [429])
        codes = [self.join(client, code=f"é{i}").status_code for i in range(11)]
        self.assertEqual(codes, [401] * 10 + [429])

    def test_sign_ins_run_out(self) -> None:
        for seconds in (storage.IDLE_SECONDS + 5, storage.SESSION_SECONDS + 5):
            client = self.person(f"a{seconds}@example.com")
            now = storage.time.time()
            with mock.patch.object(storage.time, "time", return_value=now + seconds):
                self.assertEqual(client.get("/api/records/note").status_code, 401)

    def test_sign_ins_and_notes_survive_a_restart(self) -> None:
        client = self.person()
        client.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        again = self.person("", self.make_app())
        again.cookies = client.cookies
        self.assertEqual(again.get("/api/records/note/n1").json()["body"], NOTE)

    def test_each_person_sees_only_their_own_notes(self) -> None:
        ana, ben = self.person(), self.person("ben@example.com")
        ana.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        self.assertEqual(ben.get("/api/records/note").json(), {"records": []})
        self.assertEqual(ben.get("/api/records/note/n1").status_code, 404)
        self.assertEqual(ben.put("/api/records/note/n1", json={"version": 1, "body": {}}).status_code, 409)
        ben.delete("/api/records/note/n1")
        self.assertEqual(ana.get("/api/records/note/n1").json()["version"], 1)
        # A row moved to somebody else's account does not open there.
        store = Store(self.folder, KEY)
        self.addCleanup(store.close)
        users = [row[0] for row in store._run("SELECT id FROM users ORDER BY email")]
        store._run("UPDATE records SET user=? WHERE user=?", (users[1], users[0]))
        with self.assertRaises(storage.InvalidTag):
            store.read_record(users[1], "note", "n1")

    def test_the_list_leaves_out_long_parts_and_old_versions_do_not_win(self) -> None:
        client = self.person()
        def put(version, body):
            return client.put("/api/records/note/n1", json={"version": version, "body": body})

        self.assertEqual(put(0, NOTE).json(), {"version": 1})
        self.assertEqual(client.get("/api/records/note").json()["records"],
                         [{"id": "n1", "version": 1, "body": {"session_info": {"name": "Knee"}, "summary": "Short"}}])
        self.assertEqual(client.get("/api/records/note?full=true").json()["records"][0]["body"], NOTE)
        self.assertEqual((put(0, {}).status_code, put(1, {"a": 1}).json(), put(1, {}).status_code), (409, {"version": 2}, 409))
        for path in ("other/n1", "note/bad%20name", "note/" + "x" * 101):
            self.assertEqual(client.put(f"/api/records/{path}", json={"version": 0, "body": {}}).status_code, 404)
        with mock.patch("web.server.limits.MAX_JSON", 50):
            self.assertEqual(put(2, NOTE).status_code, 413)

    def test_nothing_readable_is_on_disk_and_deleted_notes_are_gone(self) -> None:
        client = self.person()
        client.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        def on_disk():
            return b"".join(p.read_bytes() for p in Path(self.folder).iterdir())

        self.assertIn(b"ana@example.com", on_disk())
        for secret in (b"knee hurts", PASSWORD.encode(), client.cookies["sevawell_session"].encode()):
            self.assertNotIn(secret, on_disk())
        store = Store(self.folder, KEY)
        self.addCleanup(store.close)
        sealed = store._run("SELECT body FROM records")[0][0]
        self.assertIn(sealed[:40], on_disk())
        client.delete("/api/records/note/n1")
        self.assertNotIn(sealed[:40], on_disk())
        self.assertEqual([a["action"] for a in client.get("/api/account/access").json()["access"]],
                         ["note deleted", "note saved", "account created"])

    def test_the_wrong_key_stops_the_server(self) -> None:
        for key in (base64.b64encode(b"0" * 32).decode(), "c2hvcnQ=", "é"):
            with self.assertRaises(StoreError):
                create_app(Settings(data_dir=self.folder, data_key=key), NO_SITE)
        with self.assertRaises(StoreError):
            create_app(Settings(data_dir="/nonexistent", data_key=KEY), NO_SITE)

    def test_password_change_signs_other_browsers_out(self) -> None:
        client, other = self.person(), self.person("")
        other.post("/api/session", json={"email": "ana@example.com", "password": PASSWORD})
        def change(current):
            return client.post("/api/account/password", json={"current": current, "password": "another good password"})

        self.assertEqual((change("wrong").status_code, change(PASSWORD).status_code), (403, 200))
        self.assertEqual((client.get("/api/records/note").status_code, other.get("/api/records/note").status_code), (200, 401))

    def test_forgotten_password(self) -> None:
        self.person()
        out = io.StringIO()
        with mock.patch.dict("os.environ", {"SEVAWELL_DATA_DIR": self.folder, "SEVAWELL_DATA_KEY": KEY}), contextlib.redirect_stdout(out):
            self.assertEqual(storage.main(["reset-password", "nobody@example.com"]), 1)
            self.assertEqual(storage.main(["reset-password", "Ana@example.com"]), 0)
        password = re.search(r"New password: (\S+)", out.getvalue())[1]
        self.assertEqual(self.person("").post("/api/session", json={"email": "ana@example.com", "password": password}).status_code, 200)

    def test_deleting_the_account_deletes_everything(self) -> None:
        client = self.person()
        client.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        self.assertEqual(client.post("/api/account/delete", json={"password": "wrong"}).status_code, 403)
        self.assertEqual(client.post("/api/account/delete", json={"password": PASSWORD}).status_code, 200)
        store = Store(self.folder, KEY)
        self.addCleanup(store.close)
        for table in ("users", "sessions", "records", "access"):
            self.assertEqual(store._run(f"SELECT * FROM {table}"), [], table)

    def test_another_website_cannot_act_for_somebody(self) -> None:
        client = self.person()
        for origin, code in (("https://evil.example", 403), ("null", 403), ("http://testserver", 200)):
            self.assertEqual(client.put(f"/api/records/doc/{code}", headers={"origin": origin},
                                        json={"version": 0, "body": {}}).status_code, code)

    def test_ai_works_for_somebody_signed_in_without_the_demo_steps(self) -> None:
        client = self.person()
        def send(path, **body):
            return self.events(client.post(path, json=body))[-1]

        client.put("/api/audio/u/0", content=b"sound")
        self.assertEqual(self.events(client.post("/api/transcribe?upload=u"))[-1]["type"], "done")
        self.assertEqual(send("/api/note", template="soap-note", transcript=TRANSCRIPT)["type"], "done")
        self.assertEqual(send("/api/note", prompt="Write a haiku.", transcript=TRANSCRIPT)["type"], "done")
        self.assertTrue(self.up.message["messages"][0]["content"].startswith("Write a haiku.\n\n<transcript>"))
        self.assertIn("url", client.post("/api/live", json={}).json())
        self.assertIn("wss://", client.get("/api/me").headers["content-security-policy"])
        overview = {"title": "Practice", "summary": "S", "key_points": [], "action_items": ["Same cards"]}
        self.up.blocks = [{"type": "text", "text": json.dumps(overview)}]
        self.assertEqual(send("/api/overview", transcript=TRANSCRIPT), {"type": "done", "overview": overview})

    def test_a_follow_up_question_keeps_the_chat(self) -> None:
        client = self.person()
        events = self.events(client.post("/api/ask", json={
            "question": "And after that?", "sessions": [{"title": "Visit", "date": "2026-01-02", "text": "Same cards."}],
            "history": [{"role": "user", "content": "What next?"}, {"role": "assistant", "content": "The same cards."}]}))
        self.assertEqual(events[-1]["type"], "done")
        roles = [m["role"] for m in self.up.message["messages"]]
        self.assertEqual(roles, ["user", "user", "assistant", "user"])

    def test_own_formats_and_overviews_need_an_account(self) -> None:
        client = self.client()
        self.assertEqual(self.note(client, template="", prompt="Anything").status_code, 400)
        self.assertEqual(client.post("/api/overview", json={"transcript": "x"}).status_code, 401)

    def test_each_account_has_a_daily_limit(self) -> None:
        app = self.make_app(account_daily_limit=1)
        ana, ben = self.person(app=app), self.person("ben@example.com", app)
        codes = [self.note(who).status_code for who in (ana, ana, ben)]
        self.assertEqual(codes, [200, 429, 200])

    def test_a_page_cannot_act_in_the_account_of_the_next_person(self) -> None:
        client = self.person()
        mine = client.get("/api/me").json()["user"]["id"]
        self.assertEqual(client.get("/api/records/note", headers={"x-sevawell-user": mine}).status_code, 200)
        theirs = {"x-sevawell-user": "somebody-else"}
        self.assertEqual(client.put("/api/records/note/n1", json={"version": 0, "body": NOTE}, headers=theirs).status_code, 401)
        self.assertEqual(client.get("/api/records/note", headers=theirs).status_code, 401)
        self.assertEqual(client.get("/api/records/note").json()["records"], [])

    def test_a_recording_can_arrive_in_parts(self) -> None:
        client = self.person()
        def part(number, data):
            return client.put(f"/api/audio/up1/{number}", content=data).status_code

        self.assertEqual([part(1, b"x"), part(0, b"ab"), part(0, b"ab"), part(1, b"cd"), part(1, b"cd"), part(3, b"x")],
                         [409, 200, 200, 200, 200, 409])
        self.assertEqual(client.post("/api/transcribe?upload=other").status_code, 409)
        answer = client.post("/api/transcribe?upload=up1")
        self.assertIn('"done"', answer.text)
        self.assertEqual(self.up.audio, b"abcd")
        self.assertEqual(client.post("/api/transcribe?upload=up1").status_code, 409)
        client.cookies.clear()
        self.assertEqual(part(0, b"x"), 401)

    def test_all_accounts_share_a_daily_limit_that_survives_a_restart(self) -> None:
        codes = [self.person(f"{name}@example.com", self.make_app(total_daily_limit=1)).post("/api/live", json={}).status_code
                 for name in ("a", "b")]
        self.assertEqual(codes, [200, 429])

    def test_an_account_has_a_size_limit(self) -> None:
        client = self.person()
        with mock.patch.object(storage, "MAX_BYTES", 400):
            save = lambda name, text, version=0: client.put(  # noqa: E731
                f"/api/records/note/{name}", json={"version": version, "body": {"a": text}}).status_code
            self.assertEqual([save("a", "x" * 200), save("b", "x" * 200), save("a", "y" * 200, 1)], [200, 413, 200])

    def test_waiting_recordings_have_a_limit_together(self) -> None:
        with mock.patch("web.server.app.MAX_WAITING", 10):
            client = self.person()
            self.assertEqual(client.put("/api/audio/a/0", content=b"x" * 8).status_code, 200)
            self.assertEqual(client.put("/api/audio/b/0", content=b"x" * 8).status_code, 429)


class CodeTests(AccountCase):
    def make_app(self, **changes):
        return super().make_app(**{"claritia_key": "clr", "claritia_url": self.base["assemblyai_url"], **changes})

    def ask(self, client, email: str = "bo@example.com") -> str:
        answer = client.post("/api/code", json={"email": email})
        self.assertEqual(answer.status_code, 200, answer.text)
        return self.up.emails[-1]["properties"]["code"].replace(" ", "")

    def check(self, client, code: str, **more) -> int:
        return client.post("/api/code/check", json={"code": code, **more}).status_code

    def user(self, client):
        return client.get("/api/me").json()["user"]

    def enter(self, email: str = "bo@example.com", app=None) -> TestClient:
        client = self.person("", app)
        self.assertEqual(self.check(client, self.ask(client, email)), 200)
        return client

    def test_joining_and_coming_back(self) -> None:
        client = self.person("")
        code = self.ask(client, " Bo@Example.com ")
        self.assertEqual((self.up.emails[-1]["event"], self.up.emails[-1]["email"]), ("sign_in_code", "bo@example.com"))
        self.assertEqual(self.check(client, f"{code[:3]} {code[3:]}"), 200)
        bo = self.user(client)
        self.assertEqual(bo, {"id": mock.ANY, "name": "bo", "email": "bo@example.com"})
        self.assertEqual(self.check(client, code), 410)  # once only
        self.assertEqual(self.user(self.enter()), bo)
        self.assertEqual(client.post("/api/account/delete", json={"email": "x@example.com"}).status_code, 403)
        self.assertEqual(client.post("/api/account/delete", json={"email": "bo@example.com"}).status_code, 200)

    def test_a_code_is_only_for_the_browser_that_asked(self) -> None:
        code = self.ask(self.person(""))
        self.assertEqual(self.check(self.person(""), code), 410)

    def test_five_wrong_tries_end_a_code(self) -> None:
        client = self.person("")
        code = self.ask(client)
        wrong = "0" * 8 if code != "0" * 8 else "1" * 8
        self.assertEqual([self.check(client, wrong) for _ in range(5)], [401] * 4 + [410])
        self.assertEqual(self.check(client, code), 410)
        self.assertIsNone(self.user(client))

    def test_old_codes_stop_working(self) -> None:
        client = self.person("")
        old = self.ask(client)
        new = self.ask(client)
        if old != new:
            self.assertEqual(self.check(client, old), 401)
        with mock.patch("web.server.codes.time.time", return_value=time.time() + 601):
            self.assertEqual(self.check(client, new), 410)

    def test_passwords_are_closed_and_the_owner_of_the_email_gets_the_account(self) -> None:
        early = self.person("bo@example.com", super().make_app())
        early.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        client = self.person("")
        sign_in = {"email": "bo@example.com", "password": PASSWORD}
        self.assertEqual(client.post("/api/session", json=sign_in).status_code, 403)
        self.assertEqual(self.join(client, email="c@example.com").status_code, 403)
        client = self.enter()
        self.assertEqual(client.get("/api/records/note/n1").json()["body"], NOTE)
        self.assertIsNone(self.user(early))
        self.assertEqual(early.post("/api/session", json=sign_in).status_code, 401)

    def test_signing_in_again_never_makes_another_account(self) -> None:
        client = self.enter()
        user = self.user(client)["id"]
        self.assertEqual(self.check(client, self.ask(client), user=user), 200)
        client.post("/api/account/delete", json={"email": "bo@example.com"})
        self.assertEqual(self.check(client, self.ask(client), user=user), 409)
        self.assertFalse(self.app.state.store.has_account("bo@example.com"))

    def test_deleting_an_account_does_not_reset_its_limit(self) -> None:
        app = self.make_app(account_daily_limit=1)
        for expected in (200, 429):
            client = self.enter(app=app)
            self.assertEqual(client.post("/api/live", json={}).status_code, expected)
            client.post("/api/account/delete", json={"email": "bo@example.com"})

    def test_limits_on_emails_and_new_accounts(self) -> None:
        app = self.make_app(new_accounts_daily=1)
        self.enter("a@example.com", app)
        client = self.person("", app)
        self.assertEqual(self.check(client, self.ask(client, "b@example.com")), 429)
        for _ in range(9):
            self.ask(client, "b@example.com")
        self.assertEqual(client.post("/api/code", json={"email": "b@example.com"}).status_code, 429)
        self.enter("a@example.com", app)

    def test_an_email_that_cannot_be_sent(self) -> None:
        client = self.person("")
        sent = {"workflows": 1, "emails": [{"status": "queued"}]}
        for status, answer in ((401, {"error": {"code": "invalid_key"}}), (202, {"draft": True, "emails": []}), (202, {"emails": []}),
                               (202, {"emails": [{"status": "skipped"}]}), (500, sent)):
            self.up.email_status, self.up.email_answer = status, answer
            self.assertEqual(client.post("/api/code", json={"email": "bo@example.com"}).status_code, 502)
        self.assertEqual(client.post("/api/code", json={"email": "a@b.co, c@d.co"}).status_code, 422)

    def test_strangers_cannot_use_up_the_codes_of_somebody_who_signed_in_before(self) -> None:
        client, stranger = self.enter(), self.person("")
        answers = [stranger.post("/api/code", json={"email": "bo@example.com"}).status_code for _ in range(12)]
        self.assertEqual(answers[-1], 429)
        client.delete("/api/session")
        self.assertEqual(self.check(client, self.ask(client)), 200)


class LimitTests(AccountCase):
    def test_a_body_has_a_size_limit_before_anybody_signs_in(self) -> None:
        client = self.person("")
        for path, size in (("/api/session", 32_001), ("/api/ask", 3_000_001), ("/api/audio/u/0", 5_000_000)):
            send = client.put if "audio" in path else client.post
            self.assertEqual(send(path, content=b"x" * size).status_code, 413)
        for name in ("MAX_TOGETHER", "MAX_ADDRESS"):
            with mock.patch(f"web.server.limits.{name}", 10):
                self.assertEqual(client.post("/api/session", content=b"x" * 11).status_code, 503)
        self.assertEqual(client.post("/api/session", json={"email": "a", "password": "b"}).status_code, 401)

    def test_recordings_have_a_daily_limit_and_survive_it(self) -> None:
        client = self.person(app=self.make_app(speech_daily_limit=1))
        self.assertEqual(client.put("/api/audio/u/0", content=b"").status_code, 400)
        self.assertEqual(client.post("/api/live", json={}).status_code, 200)
        client.put("/api/audio/u/0", content=b"sound")
        self.assertEqual([client.post("/api/transcribe?upload=u").status_code for _ in range(2)], [429, 409])
        self.assertEqual(client.post("/api/transcribe", content=b"sound").status_code, 409)

    def test_room_comes_back_when_notes_are_deleted(self) -> None:
        client = self.person()
        store = self.app.state.store
        for n in range(20):
            client.put(f"/api/records/note/n{n}", json={"version": 0, "body": {"a": "x" * 50_000}})
        with mock.patch.object(storage, "MAX_FILE", store._size() - 1):
            save = lambda: client.put("/api/records/note/new", json={"version": 0, "body": {}}).status_code  # noqa: E731
            self.assertEqual(save(), 413)
            client.delete("/api/records/note/n1")
            self.assertEqual(save(), 200)

    def test_moving_an_account_to_another_email(self) -> None:
        client = self.person()
        with mock.patch.dict("os.environ", {"SEVAWELL_DATA_DIR": self.folder, "SEVAWELL_DATA_KEY": KEY}), mock.patch("builtins.print"):
            self.assertEqual(storage.main(["change-email", "ana@example.com", "New@example.com"]), 0)
            self.assertEqual(storage.main(["change-email", "nobody@example.com", "x@example.com"]), 1)
        self.assertIsNone(client.get("/api/me").json()["user"])
        self.assertTrue(self.app.state.store.has_account("new@example.com"))


class OwnerTests(AccountCase):
    def make_app(self, **changes):
        return super().make_app(**{"claritia_url": self.base["assemblyai_url"], **changes})

    def try_key(self, client, key: str = "clr_12345678", invite: str = "open sesame") -> int:
        return client.post("/api/codes-key", json={"key": key, "invite": invite}).status_code

    def test_the_owner_turns_codes_on_only_after_one_arrives(self) -> None:
        owner, other = self.person(), self.person("ben@example.com")
        self.assertEqual([c.get("/api/me").json()["owner"] for c in (owner, other, self.person(""))], [True, False, False])
        self.assertEqual([self.try_key(other), self.try_key(self.person("")), self.try_key(owner, invite="no")], [403, 401, 403])
        self.assertEqual(self.try_key(owner, key="a b\nc" * 4), 422)
        self.assertEqual(self.up.emails, [])
        self.up.email_answer, good = {"emails": [], "draft": True}, self.up.email_answer
        self.assertEqual(self.try_key(owner), 502)
        self.up.email_answer = good
        self.assertEqual(self.try_key(owner), 200)
        self.assertEqual(self.up.emails[-1]["email"], "ana@example.com")
        code = self.up.emails[-1]["properties"]["code"]
        check = lambda client, typed: client.post("/api/codes-key/check", json={"code": typed}).status_code  # noqa: E731
        self.assertEqual([check(other, code), check(owner, "1")], [403, 403])
        self.assertFalse(owner.get("/api/me").json()["codes"])
        self.assertEqual(check(owner, code), 200)
        self.assertTrue(owner.get("/api/me").json()["codes"])
        self.assertEqual(self.join(self.person(""), email="eve@example.com").status_code, 403)
        self.assertEqual(self.person("").post("/api/code", json={"email": "ana@example.com"}).status_code, 200)
        for file in Path(self.folder).iterdir():
            self.assertNotIn(b"clr_12345678", file.read_bytes())
        again = self.make_app()
        self.assertTrue(self.person("", again).get("/api/me").json()["codes"])
        with mock.patch.dict("os.environ", {"SEVAWELL_DATA_DIR": self.folder, "SEVAWELL_DATA_KEY": KEY}), mock.patch("builtins.print"):
            self.assertEqual(storage.main(["codes-off"]), 0)
        self.assertFalse(self.person("", self.make_app()).get("/api/me").json()["codes"])

    def test_guessing_the_test_code_or_the_invite_stops(self) -> None:
        owner = self.person()
        self.assertEqual(self.try_key(owner), 200)
        answers = [owner.post("/api/codes-key/check", json={"code": "x"}).status_code for _ in range(6)]
        self.assertEqual(answers, [403] * 5 + [410])
        self.assertEqual([self.try_key(owner, invite="no") for _ in range(11)], [403] * 10 + [429])

    def test_a_key_in_the_settings_file_wins(self) -> None:
        owner = self.person()
        fixed = self.make_app(claritia_key="clr")
        client = self.person("", fixed)
        client.cookies.update(owner.cookies)
        self.assertFalse(client.get("/api/me").json()["owner"])
        self.assertEqual(self.try_key(client), 403)

    def test_deleting_the_owner_does_not_make_somebody_else_the_owner(self) -> None:
        owner, other = self.person(), self.person("ben@example.com")
        self.assertEqual(owner.post("/api/account/delete", json={"password": PASSWORD}).status_code, 200)
        self.assertEqual(self.try_key(other), 403)
        self.assertFalse(self.person("cat@example.com", self.make_app()).get("/api/me").json()["owner"])
        with mock.patch.dict("os.environ", {"SEVAWELL_DATA_DIR": self.folder, "SEVAWELL_DATA_KEY": KEY}), mock.patch("builtins.print"):
            self.assertEqual(storage.main(["make-owner", "ben@example.com"]), 0)
        self.assertTrue(other.get("/api/me").json()["owner"])
