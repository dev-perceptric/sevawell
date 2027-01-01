"""Accounts and saved notes. Run with the other web tests."""

import base64
import contextlib
import io
import json
import re
import secrets
import tempfile
import time
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlsplit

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
        client = TestClient(app or self.app)
        client.__enter__()
        self.addCleanup(client.__exit__, None, None, None)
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
        self.assertEqual(client.get("/api/me").json(), {"accounts": False, "google": False, "user": None, "notes": True, "speech": True})
        self.assertEqual(self.join(client).status_code, 503)
        self.assertEqual(client.get("/api/records/note").status_code, 503)

    def test_joining_needs_the_code_and_the_promise(self) -> None:
        client = self.person("")
        for changes, code in (({"code": "wrong"}, 401), ({"accepted": False}, 400), ({"password": "short"}, 422),
                              ({"email": "no"}, 422)):
            self.assertEqual(self.join(client, **changes).status_code, code)
        self.assertIsNone(client.get("/api/me").json()["user"])
        self.assertEqual(self.join(client, email=" Ana@Example.com ").status_code, 200)
        self.assertEqual(client.get("/api/me").json()["user"], {"id": mock.ANY, "name": "Ana", "email": "ana@example.com", "google": False})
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
        with mock.patch("web.server.accounts.MAX_RECORD", 50):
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

        self.assertEqual(self.events(client.post("/api/transcribe", content=b"sound"))[-1]["type"], "done")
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

    def test_all_accounts_share_a_daily_limit(self) -> None:
        app = self.make_app(total_daily_limit=1)
        codes = [self.person(f"{name}@example.com", app).post("/api/live", json={}).status_code for name in ("a", "b")]
        self.assertEqual(codes, [200, 429])


class GoogleTests(AccountCase):
    def make_app(self, **changes):
        return super().make_app(**{"google_id": "client", "google_secret": "shh", "google_url": "https://google.invalid/auth",
                                   "google_token_url": self.base["assemblyai_url"] + "/google/token", **changes})

    def google(self, client, query: str = "", change=None, **says) -> str:
        """Goes to Google and back. Returns the address where the person ends up."""
        asked = client.get(f"/api/google/start{query}", follow_redirects=False).headers["location"]
        sent = {k: v[0] for k, v in parse_qs(urlsplit(asked).query).items()}
        self.up.google = {"iss": "https://accounts.google.com", "aud": "client", "exp": time.time() + 60, "sub": "g1",
                          "nonce": sent["nonce"], "email": "Bo@gmail.com", "email_verified": True, "name": "Bo", **says}
        back = {"state": sent["state"], "code": "c1", **(change or {})}
        return client.get("/api/google/callback", params=back, follow_redirects=False).headers["location"]

    def test_joining_and_coming_back_with_google(self) -> None:
        client = self.person("")
        self.assertEqual(self.google(client), "/app/")
        me = client.get("/api/me").json()["user"]
        self.assertEqual(me, {"id": mock.ANY, "name": "Bo", "email": "bo@gmail.com", "google": True})
        self.assertEqual((self.up.google_asked["client_secret"], self.up.google_asked["code"]), ("shh", "c1"))
        other = self.person("")
        self.assertEqual(self.google(other, "?popup=true", email="new@gmail.com"), "/signed-in.html")
        self.assertEqual(other.get("/api/me").json()["user"]["id"], me["id"])
        # There is no password to guess, and the email confirms a delete.
        self.assertEqual(other.post("/api/session", json={"email": "bo@gmail.com", "password": ""}).status_code, 401)
        self.assertEqual(other.post("/api/account/delete", json={"password": ""}).status_code, 403)
        self.assertEqual(other.post("/api/account/delete", json={"email": "BO@gmail.com"}).status_code, 200)
        self.assertIsNone(client.get("/api/me").json()["user"])

    def test_answers_that_are_not_for_this_browser_are_refused(self) -> None:
        for says, change, problem in (({}, {"state": "x"}, "expired"), ({}, {"code": ""}, "cancelled"), ({"nonce": "x"}, {}, "failed"),
                                      ({"aud": "x"}, {}, "failed"), ({"iss": "x"}, {}, "failed"), ({"exp": 1}, {}, "failed"),
                                      ({"email_verified": False}, {}, "unverified")):
            client = self.person("")
            self.assertEqual(self.google(client, change=change, **says), f"/app/?problem={problem}")
            self.assertIsNone(client.get("/api/me").json()["user"])

    def test_google_takes_over_an_account_only_when_it_runs_the_mailbox(self) -> None:
        early = self.person("bo@gmail.com")
        early.put("/api/records/note/n1", json={"version": 0, "body": NOTE})
        client = self.person("")
        self.assertEqual(self.google(client), "/app/")
        self.assertEqual(client.get("/api/records/note/n1").json()["body"], NOTE)
        # Whoever made it without proving the address is out.
        self.assertIsNone(early.get("/api/me").json()["user"])
        self.assertEqual(early.post("/api/session", json={"email": "bo@gmail.com", "password": PASSWORD}).status_code, 401)
        self.person("ana@clinic.example")
        self.assertEqual(self.google(self.person(""), email="ana@clinic.example", sub="g2"), "/app/?problem=taken")
        self.assertEqual(self.google(self.person(""), sub="g3"), "/app/?problem=taken")

    def test_new_accounts_stop_at_a_daily_number(self) -> None:
        app = self.make_app(new_accounts_daily=1)
        self.assertEqual([self.google(self.person("", app), sub=s, email=f"{s}@gmail.com") for s in ("a", "b")],
                         ["/app/", "/app/?problem=full"])

    def test_a_database_from_before_google_still_opens(self) -> None:
        client = self.person()
        store = self.app.state.store
        store._run("DROP INDEX users_by_google")
        store._run("ALTER TABLE users DROP COLUMN google")
        again = Store(self.folder, KEY)
        self.addCleanup(again.close)
        self.assertEqual(again.find_user("ana@example.com", PASSWORD), client.get("/api/me").json()["user"]["id"])
