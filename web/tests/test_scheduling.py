"""Online booking. Run with the other web tests."""

import time
from unittest import mock
from urllib.parse import urlsplit

from web.server import scheduling
from web.server.calendar import CalendarError, Zernio, stamp
from web.tests.test_more import CalendarCase

PAGE = {"on": True, "name": "Maya Chen, PT", "intro": "", "timezone": "America/New_York", "calendar": "google",
        "types": [{"id": "first", "name": "First visit", "minutes": 45, "video": False}, {"id": "call", "name": "Video visit", "minutes": 30, "video": True}],
        "hours": [{"day": 1, "start": "09:00", "end": "17:00"}], "notice": 12, "days": 30, "gap": 10}


class BookingTests(CalendarCase):
    def setUp(self) -> None:
        super().setUp()
        day = (int(time.time()) // 86400 + 3) * 86400
        self.nine, self.ten, self.noon = (stamp(day + h * 3600) for h in (9, 10, 12))
        self.up.slots = [self.nine, self.ten, self.noon]
        self.ana = self.connected()
        self.visitor = self.person("")

    def save(self, client=None, **changes):
        return (client or self.ana).put("/api/booking", json={**PAGE, **changes})

    def open(self, **changes) -> str:
        answer = self.save(**changes)
        self.assertEqual(answer.status_code, 200, answer.text)
        return "/api" + urlsplit(answer.json()["link"]).path

    def book(self, page, client=None, **changes):
        return (client or self.visitor).post(page, json={
            "type": "first", "start": self.nine, "name": "Ben Ruiz", "email": "ben@example.com", **changes})

    def test_setting_up_the_page(self) -> None:
        self.assertEqual(self.ana.get("/api/booking").json(), {"page": None, "link": "", "calendars": ["google"]})
        self.assertEqual(self.visitor.get("/api/booking").status_code, 401)
        ben = self.person("ben@example.com")
        self.assertEqual(self.save(ben).status_code, 409)  # No calendar yet.
        for wrong in ({"types": []}, {"hours": [{"day": 1, "start": "17:00", "end": "09:00"}]}, {"hours": PAGE["hours"] * 2},
                      {"types": PAGE["types"][:1] * 2}, {"timezone": "x\ny"}, {"days": 4000}, {"days": 7, "notice": 168}):
            self.assertEqual(self.save(**wrong).status_code, 422)
        path = self.open()
        self.assertRegex(path, r"^/api/book/maya-chen-pt-[0-9a-f]{6}$")
        self.assertEqual(self.up.asked["defaultOpenHours"], [{"days": [1], "timezone": "America/New_York", "start": "09:00", "end": "17:00"}])
        self.assertEqual(self.up.asked["buffer"], {"before": 10, "after": 10})
        self.assertEqual(self.open(name="Somebody Else"), path)  # A link that was shared goes on working.
        self.assertEqual(self.visitor.get(path).json(), {"name": "Somebody Else", "intro": "", "timezone": "America/New_York", "types": PAGE["types"]})
        self.up.calendar_status = 503
        self.assertEqual(self.save(name="Third").status_code, 502)
        self.up.calendar_status = 200
        self.assertEqual(self.ana.get("/api/booking").json()["page"]["name"], "Somebody Else")
        with open(f"{self.folder}/sevawell.db", "rb") as file:
            self.assertNotIn(b"Somebody Else", file.read())

    def test_booking_moving_and_cancelling(self) -> None:
        page = self.open()
        self.assertEqual(self.visitor.get(f"{page}/times?type=first").json(), {"times": [self.nine, self.ten, self.noon]})
        booked = self.book(page)
        self.assertEqual(booked.status_code, 200, booked.text)
        token = booked.json()["token"]
        event = self.up.events["e0"]
        self.assertEqual((event["title"], event["start"], event["visibility"]), ("First visit: Ben Ruiz", self.nine, "private"))
        self.assertEqual(event["participants"], [{"email": "ben@example.com", "name": "Ben Ruiz"}])
        self.assertIn(f"/visit/#{token}", event["description"])
        self.assertNotIn("conferencing", {k for k, v in event.items() if v})
        # The page knows at once, and nobody else gets this time, even if the calendar is slow to say so.
        self.assertNotIn(self.nine, self.visitor.get(f"{page}/times?type=first").json()["times"])
        with mock.patch.dict(self.up.events, clear=True):
            self.assertEqual(self.book(page, email="c@example.com").status_code, 409)
        shown = self.visitor.post("/api/visit", json={"token": token}).json()
        self.assertEqual((shown["clinic"], shown["start"], shown["over"], shown["can_move"]), ("Maya Chen, PT", self.nine, False, True))
        self.assertNotIn("email", shown)
        self.assertEqual(self.visitor.post("/api/visit/move", json={"token": token, "start": self.noon}).status_code, 200)
        self.assertEqual(self.up.events["e0"]["start"], self.noon)
        self.assertEqual(self.visitor.post("/api/visit/move", json={"token": token, "start": "2031-01-01T00:00:00Z"}).status_code, 409)
        self.assertEqual(self.visitor.post("/api/visit/cancel", json={"token": token}).status_code, 200)
        self.assertEqual(self.up.events, {})
        for what in ("", "/cancel"):
            gone = self.visitor.post(f"/api/visit{what}", json={"token": token})
            self.assertEqual((gone.status_code, gone.json()["detail"]), (404, scheduling.GONE))
        self.assertIn("visit cancelled online", [row["action"] for row in self.ana.get("/api/account/access").json()["access"]])

    def test_only_times_that_were_offered(self) -> None:
        page = self.open()
        for start, code in ((stamp(time.time() + 9 * 86400), 409), ("soon", 422)):
            self.assertEqual(self.book(page, start=start).status_code, code)
        # Too soon, and too far ahead, whatever Zernio says.
        self.up.slots = [stamp(int(time.time()) + 3600), stamp(int(time.time()) + 40 * 86400)]
        self.ana.put("/api/booking", json=PAGE)
        self.assertEqual(self.visitor.get(f"{page}/times?type=first").json(), {"times": []})
        self.assertEqual(self.book(page, type="other").status_code, 404)
        self.assertEqual(self.up.events, {})

    def test_what_a_visitor_types_cannot_carry_a_link(self) -> None:
        page = self.open()
        for name in ("https://evil.example", "a/c", "<b>x</b>", "  ", "x" * 81, "Call 800 555 0199", "1.1.1.1", "evil。com", "a@b.com"):
            self.assertEqual(self.book(page, name=name).status_code, 422, name)
        for email in ("no", "a@b", "a@example.com, b@example.com", "é@example.com", "a..b@example.com", ".a@example.com"):
            self.assertEqual(self.book(page, email=email).status_code, 422, email)
        self.assertEqual(scheduling.name_of("علی\u200cرضا"), "علی\u200cرضا")
        self.assertIn("name", self.book(page, name="<").json()["detail"])
        self.assertEqual(self.book(page, name="Dr. J.Núñez-O’Brien evil.com").status_code, 200)
        self.assertEqual(self.up.events["e0"]["title"], "First visit: Dr. J. Núñez-O’Brien evil. com")

    def test_bookings_are_limited(self) -> None:
        page = self.open(gap=0)
        day = (int(time.time()) // 86400 + 4) * 86400
        self.up.slots = [stamp(day + i * 3600) for i in range(12)]
        codes = [self.book(page, start=s).status_code for s in self.up.slots[:5]]
        self.assertEqual(codes, [200] * 4 + [429])
        codes = [self.book(page, start=s, email=f"p{i}@example.com").status_code for i, s in enumerate(self.up.slots[4:])]
        self.assertEqual(codes, [200] * 6 + [429] * 2)

    def test_a_call_link_and_an_answer_that_got_lost(self) -> None:
        page = self.open()
        self.up.lose_answers = 1
        token = self.book(page, type="call").json()["token"]
        self.assertEqual((len(self.up.events), self.up.events["e0"]["conferencing"]["url"]), (1, "https://meet.google.com/abc"))
        self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).json()["link"], "https://meet.google.com/abc")
        self.assertEqual(self.finish(self.ana, self.connect(self.ana, "outlook")).status_code, 200)
        self.open(calendar="outlook")
        self.assertEqual(len(self.up.asked["participants"]), 2)  # Busy in either calendar counts.
        self.up.teams = False
        self.assertEqual(self.book(page, type="call", start=self.noon).status_code, 200)
        self.assertIsNone(self.up.events["e2"]["conferencing"] if "e2" in self.up.events else self.up.events["e1"]["conferencing"])
        self.up.calendar_status = 503
        self.assertEqual(self.book(page, start=self.ten).status_code, 502)

    def test_busy_times_that_zernio_counts_as_free(self) -> None:
        self.assertEqual(self.finish(self.ana, self.connect(self.ana, "outlook")).status_code, 200)
        page = self.open(gap=0)
        self.assertEqual([a.get("calendarIds") for a in self.up.read], [None, ["primary"]])
        self.up.busy = [{"start": self.nine, "end": self.ten}]
        self.assertEqual(self.visitor.get(f"{page}/times?type=first").json()["times"], [self.ten, self.noon])
        self.assertEqual(self.book(page).status_code, 409)
        self.up.broken = {"error": {"code": "x"}}  # Then nobody knows, so nothing is offered.
        self.assertEqual((self.book(page, start=self.ten).status_code, self.save().status_code), (502, 409))

    def test_a_booking_that_zernio_is_slow_to_confirm(self) -> None:
        page = self.open()
        self.up.lose_answers = 10**9
        with mock.patch.object(scheduling, "TRY_SECONDS", 17), mock.patch.object(scheduling.time, "sleep"), \
                mock.patch.object(scheduling.threading, "Thread"):
            token = self.book(page).json()["token"]
            self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).status_code, 502)
        later = time.time() + 3600
        with mock.patch.object(scheduling.time, "time", return_value=later), mock.patch.dict(self.up.events, clear=True):
            self.assertEqual(self.book(page, email="c@example.com").status_code, 409)  # The time stays taken.
        with mock.patch.object(scheduling.time, "time", return_value=time.time() + 10 * 86400):
            self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).status_code, 409)  # Too late to add it.
        with mock.patch.object(scheduling.threading, "Thread") as thread:
            self.make_app()
        thread.assert_called_once()  # A restart does not forget it.
        self.up.lose_answers = 0
        self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).json()["start"], self.nine)
        self.assertEqual(len(self.up.events), 1)
        self.assertIn(token, self.up.events["e0"]["description"])

    def test_a_refusal_after_an_unclear_answer_is_not_a_no(self) -> None:
        page, call = self.open(), Zernio.call
        for first in (0, 524):
            answers = [first, 429, 403]

            def unclear(zernio, method, path, **options):
                if (method, path) != ("POST", "/calendars/events") or not answers:
                    return call(zernio, method, path, **options)
                call(zernio, method, path, **options)
                raise CalendarError(answers.pop(0), "x")
            with mock.patch("web.server.calendar.Zernio.call", unclear), mock.patch.object(scheduling.time, "sleep"):
                token = self.book(page, start=self.ten if first else self.nine).json()["token"]
            self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).status_code, 200)
        self.assertEqual(len(self.up.events), 2)

    def test_connecting_the_calendar_again_keeps_the_bookings(self) -> None:
        token = self.book(self.open()).json()["token"]
        self.ana.delete("/api/calendar/google")
        self.assertEqual((self.ana.get("/api/booking").json()["page"]["on"], self.up.linked), (False, {}))
        self.finish(self.ana, self.connect(self.ana))
        self.assertEqual(self.visitor.post("/api/visit/cancel", json={"token": token}).status_code, 200)

    def test_what_fails_does_not_count(self) -> None:
        page = self.open()
        call = Zernio.call

        def refused(zernio, method, path, **options):
            if (method, path) == ("POST", "/calendars/events"):
                raise scheduling.CalendarError(403, "x")
            return call(zernio, method, path, **options)
        with mock.patch("web.server.calendar.Zernio.call", refused):
            self.assertEqual([self.book(page).status_code for _ in range(5)], [502] * 5)
        self.assertEqual(self.book(page).status_code, 200)

    def test_when_the_calendar_or_the_page_goes_away(self) -> None:
        page = self.open()
        token = self.book(page).json()["token"]
        self.save(on=False)
        for answer in (self.visitor.get(page), self.visitor.get(f"{page}/times?type=first"), self.book(page, start=self.noon)):
            self.assertEqual(answer.status_code, 410)
        self.assertFalse(self.visitor.post("/api/visit", json={"token": token}).json()["can_move"])
        self.assertEqual(self.visitor.post("/api/visit/move", json={"token": token, "start": self.noon}).status_code, 410)
        self.open()
        self.up.events["e0"]["start"] = self.noon  # The clinician moved it in their own calendar.
        self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).json()["start"], self.noon)
        self.up.events.clear()
        self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).status_code, 404)
        self.assertEqual(self.ana.delete("/api/calendar/google").status_code, 200)
        self.assertEqual(self.visitor.post("/api/visit", json={"token": token}).status_code, 409)
        self.assertEqual(self.visitor.get(page).status_code, 410)
        self.assertEqual(self.visitor.get("/api/book/nobody").status_code, 404)
        self.assertEqual(self.ana.post("/api/account/delete", json={"password": "a long enough password"}).status_code, 200)
        self.assertEqual(self.visitor.get(page).status_code, 404)
        self.assertEqual(self.app.state.store._run("SELECT count(*) FROM bookings")[0][0], 0)

    def test_a_visit_that_started_stays(self) -> None:
        page = self.open()
        token = self.book(page).json()["token"]
        self.up.events["e0"]["start"] = stamp(time.time() - 60)
        self.assertTrue(self.visitor.post("/api/visit", json={"token": token}).json()["over"])
        for what in ("cancel", "move"):
            self.assertEqual(self.visitor.post(f"/api/visit/{what}", json={"token": token, "start": self.noon}).status_code, 409)
        self.assertIn("e0", self.up.events)

    def test_old_bookings_are_forgotten(self) -> None:
        page = self.open()
        store = self.app.state.store
        user = self.ana.get("/api/me").json()["user"]["id"]
        store.add_booking(user, "old token here", time.time() - 9 * 86400, time.time() - 8 * 86400, {"event": "x"})
        self.assertEqual(self.book(page).status_code, 200)
        self.assertIsNone(store.find_booking("old token here"))
