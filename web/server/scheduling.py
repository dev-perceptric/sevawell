"""Online booking: a clinician's link, where a patient picks a free time without an account.

The visit goes into the clinician's own calendar, and Google or Microsoft emails the patient. We keep a
booking until a week after the visit, so that its private link can move or cancel it. The public answers
here never say anything about the calendar except which times are free.
"""

import logging
import re
import secrets
import threading
import time
from collections import defaultdict
from contextlib import contextmanager
from typing import Iterator, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator, model_validator

from web.server.accounts import address_of, signed_in
from web.server.calendar import CalendarError, Calendars, Provider, link_of, moment, stamp
from web.server.settings import Settings
from web.server.store import Store

log = logging.getLogger("sevawell.scheduling")
KEEP_SECONDS = 60
JUST_BOOKED = 15 * 60  # Outlook can take a while to show a new visit as busy
# What Zernio accepts.
EMAIL = r"^\s*[A-Za-z0-9_'+.-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}\s*$"
CLOCK = r"^([01]\d|2[0-3]):[0-5]\d$"
# Names go into an email that the clinician's calendar sends, so nobody can put a web address in one.
NOT_A_NAME = re.compile(r"[<>@/\\\x00-\x1f\x7f]|\bwww\b|\w\.\w{2,}", re.I)
TAKEN = "That time was just taken. Please choose another one."
GONE = "This visit isn’t booked any more."
CLOSED = "Online booking is closed right now. Please contact the clinic."


class VisitType(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{1,40}$")
    name: str = Field(min_length=1, max_length=80)
    minutes: int = Field(ge=10, le=240)
    video: bool = False


class Hours(BaseModel):
    day: int = Field(ge=0, le=6)  # 0 is Sunday
    start: str = Field(pattern=CLOCK)
    end: str = Field(pattern=CLOCK)

    @model_validator(mode="after")
    def in_order(self) -> "Hours":
        if self.start >= self.end:
            raise ValueError("The day has to end after it starts.")
        return self


class Page(BaseModel):
    on: bool
    name: str = Field(min_length=1, max_length=80)
    intro: str = Field(default="", max_length=300)
    timezone: str = Field(pattern=r"^[A-Za-z0-9_+/-]{1,64}$")
    calendar: Provider
    types: list[VisitType] = Field(min_length=1, max_length=10)
    hours: list[Hours] = Field(min_length=1, max_length=7)
    notice: int = Field(ge=0, le=14 * 24)  # hours
    days: int = Field(ge=1, le=90)
    gap: int = Field(ge=0, le=120)  # minutes

    @model_validator(mode="after")
    def once_each(self) -> "Page":
        if len({h.day for h in self.hours}) < len(self.hours) or len({t.id for t in self.types}) < len(self.types):
            raise ValueError("Each day and each visit type can only be there once.")
        return self


class Booking(BaseModel):
    type: str = Field(max_length=40)
    start: str = Field(max_length=40)
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(max_length=254, pattern=EMAIL)

    @field_validator("name")
    @classmethod
    def a_name(cls, name: str) -> str:
        name = " ".join(name.split())
        if not name or NOT_A_NAME.search(name):
            raise ValueError("Please enter a name.")
        return name


class Link(BaseModel):
    token: str = Field(min_length=10, max_length=100)


class Move(Link):
    start: str = Field(max_length=40)


def scheduling(held: Calendars, settings: Settings, store: Optional[Store]) -> APIRouter:
    router = APIRouter()
    if not store:
        return router
    kept: dict[tuple[str, str], tuple[float, list[float]]] = {}
    locks: dict[str, threading.Lock] = defaultdict(threading.Lock)
    # Visitors wait for Zernio in threads that everybody shares, so only a few do it at once.
    room = threading.BoundedSemaphore(8)

    @contextmanager
    def turn(user: str = "") -> Iterator[None]:
        """Room to ask Zernio. With `user`, also keeps everybody else from changing this person's bookings."""
        busy = HTTPException(503, "Many people are booking right now. Please try again in a moment.")
        if not room.acquire(timeout=3):
            raise busy
        try:
            if user and not locks[user].acquire(timeout=10):
                raise busy
            try:
                yield
            finally:
                if user:
                    locks[user].release()
        finally:
            room.release()

    def me(request: Request) -> dict:
        user = signed_in(request, store)
        if not user:
            raise HTTPException(401, "Please sign in.")
        if not held.on():
            raise HTTPException(404, "Calendars are not connected on this server yet.")
        return user

    def limit(names: dict[str, int], message: str) -> None:
        if store.take(names):
            raise HTTPException(429, message)

    def home(request: Request) -> str:
        return f"https://{settings.app_domain}/" if settings.app_domain else str(request.base_url)

    def accounts_of(user: str, page: dict) -> tuple[str, list[str]]:
        """The calendar that visits go into, and all those that say when this person is busy."""
        mine = held.of(user)
        return mine.get(page["calendar"], ""), list(mine.values())

    def open_page(slug: str) -> dict:
        found = store.booking_page(slug=slug[:100])
        if not found:
            raise HTTPException(404, "There’s no booking page here. Please check the link.")
        if not (held.on() and found["body"]["on"] and accounts_of(found["user"], found["body"])[0]):
            raise HTTPException(410, CLOSED)
        return found

    def type_of(page: dict, which: str) -> dict:
        found = next((t for t in page["types"] if t["id"] == which), None)
        if not found:
            raise HTTPException(404, "This kind of visit can’t be booked any more. Please start again.")
        return found

    def ask(user: str, page: dict, minutes: int) -> list[float]:
        """When this person is free, straight from their calendars."""
        now = time.time()
        step = 15 if minutes < 30 else 30
        found = held.zernio.call("POST", "/calendars/availability-queries", json={
            "participants": [{"accountId": a} for a in accounts_of(user, page)[1]],
            "from": stamp(now + page["notice"] * 3600), "to": stamp(now + page["days"] * 86400),
            "durationMinutes": minutes, "intervalMinutes": step, "roundTo": step, "method": "collective",
            "buffer": {"before": page["gap"], "after": page["gap"]},
            "defaultOpenHours": [{"days": [h["day"]], "timezone": page["timezone"], "start": h["start"], "end": h["end"]} for h in page["hours"]]})
        recent, gap = store.just_booked(user, now - JUST_BOOKED), page["gap"] * 60
        try:
            starts = sorted({moment(slot["from"]) for slot in found["timeSlots"]})
        except (KeyError, TypeError, ValueError) as error:
            raise CalendarError(0, "a time we cannot read") from error
        # Zernio keeps to these too. This is so that no answer of theirs can offer what the clinician didn't.
        earliest, latest = now + page["notice"] * 3600, now + page["days"] * 86400
        return [s for s in starts if earliest <= s <= latest
                and not any(s < ends + gap and starts_ < s + minutes * 60 + gap for starts_, ends in recent)][:3000]

    def failed(what: str, error: CalendarError, message: str) -> HTTPException:
        log.error("%s: %s", what, error)
        return HTTPException(502, message)

    def free(user: str, page: dict, visit: dict, request: Request) -> list[float]:
        limit({f"booking times {user}": 2000, f"booking times from {address_of(request)}": 400, "booking times": settings.calendar_daily_limit}, CLOSED)
        try:
            return ask(user, page, visit["minutes"])
        except CalendarError as error:
            raise failed("Free times could not be read", error, "The free times couldn’t be loaded. Please try again in a moment.") from error

    def chosen(text: str, times: list[float]) -> float:
        try:
            start = moment(text)
        except ValueError as error:
            raise HTTPException(422, "Please choose a time.") from error
        if start not in times:
            raise HTTPException(409, TAKEN)
        return start

    def changed(user: str) -> None:
        """The home page and the booking page both read the calendar again."""
        with held.lock:
            held.kept.pop(user, None)
        for key in [key for key in list(kept) if key[0] == user]:
            kept.pop(key, None)

    # The clinician's side

    def mine(user: dict, request: Request) -> dict:
        found = store.booking_page(user=user["id"])
        return {"page": found and found["body"], "link": f"{home(request)}book/{found['slug']}" if found else "",
                "calendars": list(held.of(user["id"]))}

    @router.get("/api/booking")
    def read_page(request: Request, user: dict = Depends(me)) -> dict:
        return mine(user, request)

    @router.put("/api/booking")
    def save_page(body: Page, request: Request, user: dict = Depends(me)) -> dict:
        page = body.model_dump()
        if page["on"]:
            if page["calendar"] not in held.of(user["id"]):
                raise HTTPException(409, "Connect this calendar first, so that Sevawell knows when you’re free.")
            limit({f"booking page {user['id']}": 200}, "You’ve changed this many times today. Please try again tomorrow.")
            try:
                with turn():
                    ask(user["id"], page, page["types"][0]["minutes"])
            except CalendarError as error:
                raise failed("Booking hours could not be tried", error,
                             "Your calendar couldn’t be checked with these hours, so nothing was saved. Please try again in a moment.") from error
        words = re.sub(r"[^a-z0-9]+", "-", body.name.lower()).strip("-")[:40].strip("-")
        store.save_booking_page(user["id"], "-".join(filter(None, [words, secrets.token_hex(3)])), page)
        store.note_access(user["id"], "online booking turned on" if page["on"] else "online booking turned off", address=address_of(request))
        changed(user["id"])
        return mine(user, request)

    # The patient's side. Nobody is signed in here.

    @router.get("/api/book/{slug}")
    def show_page(slug: str) -> dict:
        page = open_page(slug)["body"]
        return {name: page[name] for name in ("name", "intro", "timezone", "types")}

    @router.get("/api/book/{slug}/times")
    def times(slug: str, type: str, request: Request) -> dict:
        found = open_page(slug)
        user, page = found["user"], found["body"]
        visit = type_of(page, type)
        until, starts = kept.get((user, visit["id"]), (0, []))
        if until < time.time():
            with turn():
                until, starts = kept.get((user, visit["id"]), (0, []))
                if until < time.time():
                    starts = free(user, page, visit, request)
                    if len(kept) > 500:
                        kept.clear()
                    kept[user, visit["id"]] = (time.time() + KEEP_SECONDS, starts)
        return {"times": [stamp(s) for s in starts]}

    @router.post("/api/book/{slug}")
    def book(slug: str, body: Booking, request: Request) -> dict:
        found = open_page(slug)
        user, page = found["user"], found["body"]
        visit, email = type_of(page, body.type), body.email.strip()
        with turn(user):
            start = chosen(body.start, free(user, page, visit, request))
            # Each booking sends an email from the clinician's calendar, so this cannot be used to send many.
            limit({f"bookings from {address_of(request)}": 10, f"bookings by {email.lower()}": 4, f"bookings at {user}": 40},
                  "No more visits can be booked online today. Please contact the clinic.")
            account, _all = accounts_of(user, page)
            token, end = secrets.token_urlsafe(24), start + visit["minutes"] * 60
            saved = {"account": account, "event": "", "slug": found["slug"], "type": visit, "name": body.name, "email": email, "link": ""}
            try:
                booking = store.add_booking(user, token, start, end, saved)
            except ValueError as error:
                raise HTTPException(503, CLOSED) from error
            try:
                event = create(page, saved, booking, start, end, f"{home(request)}visit/#{token}")
                saved.update(event=event["id"], link=link_of(event) or "")
            except (CalendarError, KeyError) as error:
                store.delete_booking(booking)
                reason = error if isinstance(error, CalendarError) else CalendarError(0, "no id")
                raise failed("A visit could not be booked", reason, "This time couldn’t be booked. Please try again in a moment.") from error
            store.change_booking(user, booking, start, end, saved)
            store.note_access(user, "visit booked online")
            changed(user)
        return {"token": token}

    def create(page: dict, saved: dict, booking: str, start: float, end: float, link: str) -> dict:
        provider = page["calendar"]
        event = {"accountId": saved["account"], "title": f"{saved['type']['name']}: {saved['name']}", "start": stamp(start), "end": stamp(end),
                 "timezone": page["timezone"], "participants": [{"email": saved["email"], "name": saved["name"]}], "visibility": "private",
                 "description": f"Visit with {page['name']}.\n\nTo move or cancel it: {link}"}
        call = {"google": "google_meet", "outlook": "teams"}[provider] if saved["type"]["video"] else ""
        sure = True
        while True:
            try:
                return held.zernio.call("POST", "/calendars/events", once=f"{booking}-{call or 'plain'}",
                                        json={**event, **({"conferencing": call} if call else {})})
            except CalendarError as error:
                if call and error.status == 400:
                    call = ""  # This mailbox has no Teams. The visit matters more than its link.
                    log.error("A visit was booked without its call link: %s", error)
                elif sure and error.status in (0, 409, 500, 502, 503, 504):
                    sure = False  # It may have worked and only the answer got lost, so ask again under the same name.
                else:
                    raise

    def booking_of(token: str) -> dict:
        found = store.find_booking(token)
        if not found or not found["body"]["event"]:
            raise HTTPException(404, GONE)
        return found

    def event_of(found: dict) -> dict:
        """The visit as it is in the calendar now: the clinician may have moved or deleted it there."""
        saved = found["body"]
        if not held.on() or saved["account"] not in held.of(found["user"]).values():
            raise HTTPException(409, "This visit can’t be changed online any more. Please contact the clinic.")
        try:
            event = held.zernio.call("GET", f"/calendars/events/{saved['event']}", params={"accountId": saved["account"]})
            if event.get("status") != "cancelled":
                return {**event, "starts": moment(event["start"]), "ends": moment(event["end"])}
        except CalendarError as error:
            if error.status not in (404, 410):
                raise failed("A booked visit could not be read", error, "Your visit couldn’t be loaded. Please try again in a moment.") from error
        except (KeyError, TypeError, ValueError) as error:
            raise HTTPException(502, "Your visit couldn’t be loaded. Please try again in a moment.") from error
        raise HTTPException(404, GONE)

    def count(found: dict, request: Request, what: Literal["read", "changed"]) -> None:
        most = 200 if what == "read" else 10
        limit({f"visit {what} {found['id']}": most, f"visits {what} from {address_of(request)}": most * 3},
              "This was opened or changed many times today. Please contact the clinic.")

    @router.post("/api/visit")
    def show_visit(body: Link, request: Request) -> dict:
        found = booking_of(body.token)
        count(found, request, "read")
        with turn():
            event = event_of(found)
        saved, page = found["body"], store.booking_page(user=found["user"])
        if not page:
            raise HTTPException(404, GONE)
        page = page["body"]
        return {"clinic": page["name"], "timezone": page["timezone"], "name": saved["name"], "type": saved["type"], "slug": saved["slug"],
                "start": stamp(event["starts"]), "end": stamp(event["ends"]), "link": link_of(event) or saved["link"],
                "over": event["starts"] <= time.time(),
                "can_move": page["on"] and any(t["id"] == saved["type"]["id"] and t["minutes"] == saved["type"]["minutes"] for t in page["types"])}

    @router.post("/api/visit/move")
    def move(body: Move, request: Request) -> dict:
        found = booking_of(body.token)
        user, saved = found["user"], found["body"]
        page = open_page(saved["slug"])["body"]
        visit = type_of(page, saved["type"]["id"])
        count(found, request, "changed")
        with turn(user):
            found = booking_of(body.token)
            if event_of(found)["starts"] <= time.time():
                raise HTTPException(409, "This visit has already started, so it can’t be moved.")
            start = chosen(body.start, free(user, page, visit, request))
            end = start + visit["minutes"] * 60
            try:
                held.zernio.call("PATCH", f"/calendars/events/{saved['event']}", json={
                    "accountId": saved["account"], "start": stamp(start), "end": stamp(end)})
            except CalendarError as error:
                raise failed("A visit could not be moved", error, "Your visit couldn’t be moved. Please try again in a moment.") from error
            store.change_booking(user, found["id"], start, end, {**saved, "type": visit})
            store.note_access(user, "visit moved online")
            changed(user)
        return {"ok": True}

    @router.post("/api/visit/cancel")
    def cancel(body: Link, request: Request) -> dict:
        found = booking_of(body.token)
        count(found, request, "changed")
        with turn(found["user"]):
            saved = found["body"]
            if event_of(found)["starts"] <= time.time():
                raise HTTPException(409, "This visit has already started, so it can’t be cancelled here.")
            try:
                held.zernio.call("DELETE", f"/calendars/events/{saved['event']}", params={"accountId": saved["account"]})
            except CalendarError as error:
                if error.status != 404:
                    raise failed("A visit could not be cancelled", error, "Your visit couldn’t be cancelled. Please try again in a moment.") from error
            store.delete_booking(found["id"])
            store.note_access(found["user"], "visit cancelled online")
            changed(found["user"])
        return {"ok": True}

    return router
