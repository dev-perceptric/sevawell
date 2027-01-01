"""Calendars, documents, titles and follow-up emails. Run with the other web tests."""

import io
import json
import time
import zipfile
from unittest import mock
from urllib.parse import parse_qs, urlsplit

from web.server import calendar, documents
from web.tests.test_accounts import AccountCase
from web.tests.test_web import TRANSCRIPT

GOOGLE = {"items": [
    {"id": "1", "status": "confirmed", "summary": "Ana, knee", "start": {"dateTime": "2027-01-04T09:00:00-05:00"},
     "end": {"dateTime": "2027-01-04T09:30:00-05:00"}, "location": "Join at https://clinic.zoom.us/j/123?pwd=x, please"},
    {"id": "2", "status": "confirmed", "summary": "No thanks", "start": {"dateTime": "2027-01-04T10:00:00Z"},
     "end": {"dateTime": "2027-01-04T11:00:00Z"}, "attendees": [{"self": True, "responseStatus": "declined"}]},
    {"id": "3", "status": "cancelled"},
    {"id": "4", "summary": "Away", "start": {"date": "2027-01-04"}, "end": {"date": "2027-01-05"}, "hangoutLink": "javascript:alert(1)"},
]}


class CalendarTests(AccountCase):
    def make_app(self, **changes):
        return super().make_app(**{"composio_url": self.base["assemblyai_url"], **changes})

    def turn_on(self, client, key="composio-key", invite="open sesame"):
        return client.post("/api/calendar-key", json={"key": key, "invite": invite})

    def connect(self, client, provider="google"):
        """Returns what the browser brings back."""
        self.assertEqual(client.post(f"/api/calendar/{provider}").status_code, 200)
        account = f"ca_{len(self.up.links) - 1}"
        self.up.linked[account]["status"] = "ACTIVE"
        return parse_qs(urlsplit(self.up.links[-1]["callback_url"]).query)["calendar"][0]

    def finish(self, client, state):
        return client.post("/api/calendar/finish", json={"state": state})

    def test_only_the_owner_turns_calendars_on(self) -> None:
        owner, other = self.person(), self.person("ben@example.com")
        self.assertEqual(self.turn_on(self.person("")).status_code, 401)
        self.assertEqual(self.turn_on(other).status_code, 403)
        self.assertEqual(self.turn_on(owner, invite="wrong").status_code, 403)
        refused = self.turn_on(owner, key="another-key")
        self.assertEqual(refused.status_code, 502)
        self.assertNotIn("secret", refused.text)
        self.assertEqual(other.post("/api/calendar/google").status_code, 404)
        self.assertEqual(other.get("/api/calendar/visits").status_code, 404)
        self.up.setups.clear()
        self.assertEqual(self.turn_on(owner).status_code, 200)
        self.assertEqual(self.turn_on(owner).status_code, 200)
        self.assertEqual([s["toolkit"] for s in self.up.setups], ["googlecalendar", "outlook"])
        self.assertNotIn("Calendars.ReadWrite", self.up.setups[1]["scopes"])
        self.assertEqual(owner.get("/api/me").json()["calendar"], {"on": True, "owner": True})
        self.assertEqual(other.get("/api/me").json()["calendar"], {"on": True, "owner": False})
        again = self.person("", self.make_app())
        again.cookies = other.cookies
        self.assertTrue(again.get("/api/me").json()["calendar"]["on"])
        with open(f"{self.folder}/sevawell.db", "rb") as file:
            self.assertNotIn(b"composio-key", file.read())

    def test_connecting_and_seeing_visits(self) -> None:
        ana = self.person()
        self.turn_on(ana)
        self.assertEqual(ana.get("/api/calendar/visits").json(), {"connected": False, "visits": [], "unread": []})
        self.up.visits = GOOGLE
        self.assertEqual(self.finish(ana, self.connect(ana)).json(), {"provider": "google"})
        self.assertEqual(ana.get("/api/calendar").json(), {"on": True, "google": True, "outlook": False})
        answer = ana.get("/api/calendar/visits").json()
        self.assertEqual(answer, {"connected": True, "unread": [], "visits": [
            {"id": "4", "title": "Away", "start": "2027-01-04T00:00:00", "end": "2027-01-05T00:00:00", "is_all_day": True},
            {"id": "1", "title": "Ana, knee", "start": "2027-01-04T09:00:00-05:00", "end": "2027-01-04T09:30:00-05:00", "is_all_day": False,
             "meeting_url": "https://clinic.zoom.us/j/123?pwd=x"}]})
        self.assertEqual(ana.get("/api/calendar/visits").json(), answer)
        self.assertEqual(len(self.up.reads), 1)  # The second answer was kept.
        read = self.up.reads[0]
        self.assertEqual(read["method"], "GET")
        self.assertNotIn("ana@example.com", json.dumps([read, self.up.links]))
        self.assertNotIn("description", json.dumps(read))

    def test_outlook(self) -> None:
        event = {"id": "o", "subject": "Ben", "start": {"dateTime": "2027-01-04T09:00:00.0000000"}, "end": {"dateTime": "2027-01-04T10:00:00.0000000"},
                 "onlineMeeting": {"joinUrl": "https://teams.microsoft.com/l/meetup-join/1"}}
        self.assertEqual(calendar.from_outlook(event), {
            "id": "o", "title": "Ben", "start": "2027-01-04T09:00:00Z", "end": "2027-01-04T10:00:00Z", "is_all_day": False,
            "meeting_url": "https://teams.microsoft.com/l/meetup-join/1"})
        self.assertEqual(calendar.from_outlook({**event, "isAllDay": True})["start"], "2027-01-04T09:00:00")
        self.assertIsNone(calendar.from_outlook({**event, "isCancelled": True}))
        self.assertIsNone(calendar.from_outlook({**event, "responseStatus": {"response": "declined"}}))
        self.assertIsNone(calendar.from_outlook({"subject": "Broken"}))

    def test_a_link_only_works_for_whoever_opened_it(self) -> None:
        ana, ben = self.person(), self.person("ben@example.com")
        self.turn_on(ana)
        for stranger, said in ((self.person(""), 401), (ben, 410)):
            state = self.connect(ana)
            self.assertEqual(self.finish(stranger, state).status_code, said)
            self.assertEqual((self.finish(ana, state).status_code, self.up.linked), (410, {}))
        # Even when the one who sent the link was faster.
        state = self.connect(ana)
        self.assertEqual(self.finish(ana, state).status_code, 200)
        self.assertEqual(self.finish(ben, state).status_code, 410)
        self.assertEqual((ana.get("/api/calendar").json()["google"], self.up.linked), (False, {}))
        self.assertEqual(self.finish(ana, "é").status_code, 410)
        state = self.connect(ana)
        with mock.patch.object(calendar.time, "time", return_value=time.time() + 700):
            self.assertEqual(self.finish(ana, state).status_code, 410)
            ana.get("/api/calendar/visits")  # Cleans up what ran out.
        self.assertEqual(self.up.linked, {})
        state = self.connect(ana)
        self.assertEqual(self.finish(ana, state).status_code, 200)
        self.assertEqual(self.finish(ana, state).status_code, 410)
        state = self.connect(ben)
        list(self.up.linked.values())[-1]["status"] = "FAILED"
        self.assertEqual(self.finish(ben, state).status_code, 409)
        self.assertEqual(len(self.up.linked), 1)
        self.assertFalse(ben.get("/api/calendar").json()["google"])

    def test_a_page_cannot_say_which_calendar_is_its_own(self) -> None:
        ana, ben = self.person(), self.person("ben@example.com")
        self.turn_on(ana)
        self.finish(ana, self.connect(ana))
        self.assertEqual(ben.put("/api/records/calendar/x", json={"version": 0, "body": {"google": "ca_0"}}).status_code, 404)
        self.assertEqual(ben.get("/api/calendar/visits").json()["connected"], False)
        self.assertEqual(ben.delete("/api/calendar/google").status_code, 200)
        self.assertIn("ca_0", self.up.linked)

    def test_disconnecting_and_deleting_end_the_access(self) -> None:
        ana, ben = self.person(), self.person("ben@example.com")
        self.turn_on(ana)
        for client in (ana, ben):
            self.finish(client, self.connect(client))
        self.finish(ben, self.connect(ben))  # Another calendar takes the place of the first.
        self.assertEqual(sorted(self.up.linked), ["ca_0", "ca_2"])
        self.assertEqual(ana.delete("/api/calendar/google").status_code, 200)
        self.assertFalse(ana.get("/api/calendar").json()["google"])
        self.connect(ben, "outlook")  # Agreed to, but never finished.
        user = ben.get("/api/me").json()["user"]["id"]
        self.assertEqual(ben.post("/api/account/delete", json={"password": "a long enough password"}).status_code, 200)
        self.assertEqual((self.up.linked, self.app.state.store.secret(f"calendar {user}")), ({}, ""))

    def test_when_the_calendar_cannot_be_read(self) -> None:
        ana = self.person()
        self.turn_on(ana)
        self.finish(ana, self.connect(ana))
        self.up.calendar_status = 500
        self.assertEqual(ana.get("/api/calendar/visits").status_code, 502)
        self.assertTrue(ana.get("/api/calendar").json()["google"])
        self.up.calendar_status = 401  # Refused, but Composio still has the sign-in.
        self.assertEqual(ana.get("/api/calendar/visits").status_code, 502)
        self.up.linked["ca_0"]["status"] = "EXPIRED"
        self.assertEqual(ana.get("/api/calendar/visits").json(), {"connected": False, "visits": [], "unread": []})
        self.assertFalse(ana.get("/api/calendar").json()["google"])

    def test_reads_are_limited(self) -> None:
        ana = self.person("", self.make_app(calendar_daily_limit=2))
        self.join(ana)
        self.turn_on(ana)
        self.up.visits = GOOGLE
        self.finish(ana, self.connect(ana))
        first = ana.get("/api/calendar/visits").json()
        with mock.patch.object(calendar.time, "time", return_value=time.time() + 400):
            self.assertEqual(ana.get("/api/calendar/visits").json(), first)
        self.assertEqual(len(self.up.reads), 1)

    def test_a_day_is_not_clear_when_we_do_not_know(self) -> None:
        ana = self.person()
        self.turn_on(ana)
        self.up.visits = GOOGLE
        for provider in ("google", "outlook"):
            self.finish(ana, self.connect(ana, provider))
        read = calendar.read_visits

        def only_google(composio, provider, *who):
            if provider == "outlook":
                raise calendar.CalendarError(500, "x")
            return read(composio, provider, *who)
        with mock.patch.object(calendar, "read_visits", only_google):
            answer = ana.get("/api/calendar/visits").json()
        self.assertEqual((len(answer["visits"]), answer["unread"]), (2, ["outlook"]))
        self.up.visits = {"items": [], "value": []}
        self.assertEqual(ana.get("/api/calendar/visits").json(), {"connected": True, "visits": [], "unread": []})
        fresh = self.person("ben@example.com")
        self.finish(fresh, self.connect(fresh))
        with mock.patch.object(self.app.state.store, "take", return_value="calendars"):
            self.assertEqual(fresh.get("/api/calendar/visits").status_code, 429)

    def test_leaving_while_a_calendar_connects(self) -> None:
        ana = self.person()
        self.turn_on(ana)
        state, user = self.connect(ana), ana.get("/api/me").json()["user"]["id"]
        call, store = calendar.Composio.call, self.app.state.store

        def leaves(composio, method, path, **options):
            found = call(composio, method, path, **options)
            if method == "GET" and "connected_accounts" in path and store.has_account("ana@example.com"):
                self.assertEqual(ana.post("/api/account/delete", json={"password": "a long enough password"}).status_code, 200)
            return found
        with mock.patch.object(calendar.Composio, "call", leaves):
            self.assertEqual(self.finish(ana, state).status_code, 409)
        self.assertEqual((self.up.linked, store.secret(f"calendar {user}")), ({}, ""))


def word(text: str) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as file:
        file.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                                           f"<w:body><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body></w:document>")
    return out.getvalue()


class DocumentTests(AccountCase):
    def send(self, client, name, data):
        return client.post("/api/document", content=data, headers={"x-sevawell-file": name})

    def test_reading_documents(self) -> None:
        client = self.person()
        self.assertEqual(self.send(self.person(""), "a.txt", b"x").status_code, 401)
        self.assertEqual(self.send(client, "r%C3%A9sum%C3%A9.txt", "Café: knee".encode()).json(),
                         {"name": "résumé.txt", "kind": "text", "chars": 10, "text": "Café: knee", "truncated": False})
        self.assertEqual(self.send(client, "../../letter.DOCX", word("Dear Ana")).json()["text"], "Dear Ana")
        for name, data, said in (("a.exe", b"x", "PDF, Word"), ("a.pdf", b"no", "could not be read"), ("a.txt", b"", "No text"), ("", b"x", "PDF, Word")):
            answer = self.send(client, name, data)
            self.assertEqual(answer.status_code, 422)
            self.assertIn(said, answer.json()["detail"])
        self.assertEqual(self.send(client, "big.txt", b"x" * (documents.MAX_FILE + 1)).status_code, 413)

    def test_a_document_that_takes_too_much_is_given_up_on(self) -> None:
        client = self.person()
        with mock.patch.object(documents, "READER", "import time; time.sleep(9)"), mock.patch.object(documents, "SECONDS", 1):
            self.assertIn("too long", self.send(client, "a.txt", b"x").json()["detail"])
        with mock.patch.object(documents, "READER", "import resource; resource.setrlimit(resource.RLIMIT_AS, ({memory}, {memory})); x = bytearray(900_000_000)"):
            self.assertIn("smaller", self.send(client, "a.txt", b"x").json()["detail"])
        loud = "import sys; sys.stderr.write('x' * 50_000_000); print('{{}}')"
        with mock.patch.object(documents, "READER", loud), mock.patch.object(documents.subprocess, "run", wraps=documents.subprocess.run) as run:
            self.send(client, "a.txt", b"x")
            self.assertEqual(run.call_args.kwargs["stderr"], documents.subprocess.DEVNULL)
        with mock.patch.object(documents, "READER", "import os, json; print(json.dumps(dict(success=True, text=str(dict(os.environ)))))"):
            with mock.patch.dict("os.environ", {"SEVAWELL_DATA_KEY": "the key"}):
                self.assertNotIn("the key", self.send(client, "a.txt", b"x").text)


class BusyTests(AccountCase):
    def test_slow_documents_hold_nobody_else_up(self) -> None:
        from concurrent.futures import ThreadPoolExecutor
        people = [self.person(f"p{n}@example.com") for n in range(4)]
        other = self.person("other@example.com")
        with mock.patch.object(documents, "READER", "import time; time.sleep(2); print('{{}}')"), ThreadPoolExecutor(8) as pool:
            sent = [pool.submit(client.post, "/api/document", content=b"x", headers={"x-sevawell-file": "a.txt"}) for client in people * 2]
            time.sleep(.5)
            began = time.time()
            self.assertEqual(other.get("/api/me").status_code, 200)
            self.assertLess(time.time() - began, 1)
            self.assertIn(429, [answer.result().status_code for answer in sent])  # One at a time for each person.


class WritingTests(AccountCase):
    def last(self, answer):
        self.assertEqual(answer.status_code, 200, answer.text)
        return json.loads(answer.text.strip().splitlines()[-1])

    def test_a_new_title(self) -> None:
        self.up.blocks = [{"type": "text", "text": json.dumps({"title": "Knee review"})}]
        body = {"transcript": TRANSCRIPT, "own_notes": ""}
        self.assertEqual(self.person("").post("/api/title", json=body).status_code, 401)
        self.assertEqual(self.last(self.person().post("/api/title", json=body))["title"], {"title": "Knee review"})
        self.assertEqual(list(self.up.message["output_config"]["format"]["schema"]["properties"]), ["title"])

    def test_a_follow_up_email(self) -> None:
        email = {"subject": "After your visit", "body": "Hello [Name]"}
        self.up.blocks = [{"type": "text", "text": json.dumps(email)}]
        self.assertEqual(self.person("").post("/api/followup", json={"note": "x"}).status_code, 401)
        self.assertEqual(self.last(self.person().post("/api/followup", json={"note": "Knee pain"}))["email"], email)
        self.assertIn("Knee pain", self.up.message["messages"][0]["content"])

    def test_asking_about_a_document(self) -> None:
        client = self.person()
        self.up.blocks = [{"type": "text", "text": "Yes."}]
        attached = [{"title": "letter.pdf", "text": "Dear Ana", "cut": True}]
        session = {"title": "Knee", "date": "2027-01-04", "text": "Pain"}
        self.assertEqual(client.post("/api/ask", json={"question": "?"}).status_code, 422)
        self.assertEqual(client.post("/api/ask", json={"question": "?", "attached": attached * 6}).status_code, 422)
        self.assertEqual(self.last(client.post("/api/ask", json={"question": "?", "attached": attached}))["answer"][0]["text"], "Yes.")
        self.last(client.post("/api/ask", json={"question": "?", "attached": attached, "sessions": [session]}))
        sent = self.up.message["messages"][0]["content"]
        self.assertEqual([d["title"] for d in sent], ["Knee", "letter.pdf"])
        self.assertIn("first part", sent[1]["context"])
        self.assertIn("cache_control", sent[1])
