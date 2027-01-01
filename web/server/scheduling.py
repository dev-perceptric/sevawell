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
import unicodedata
from collections import Counter, defaultdict
from contextlib import contextmanager
from typing import Iterator, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, model_validator

from web.server.accounts import address_of, signed_in
from web.server.calendar import CalendarError, Calendars, Provider, link_of, moment, stamp
from web.server.settings import Settings
from web.server.store import Store

log = logging.getLogger("sevawell.scheduling")
KEEP_SECONDS = 60
JUST_BOOKED = 15 * 60  # Outlook can take a while to show a new visit as busy
TRY_SECONDS = 25  # Traefik ends a request after a minute, and the free times were asked for before
CLOCK = r"^([01]\d|2[0-3]):[0-5]\d$"
# What Zernio accepts.
EMAIL = re.compile(r"(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}")
TAKEN = "That time was just taken. Please choose another one."
UNCONFIRMED = "Your visit isn’t confirmed yet. Please try again in a minute."
UNREADABLE = "calendar_unreadable"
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
    name: str = Field(max_length=200)
    email: str = Field(max_length=300)


def name_of(text: str) -> str:
    """A name goes into an email that the clinician's calendar sends, so it can hold no web address, phone
    number or anything else that is not a name."""
    name = " ".join(re.sub(r"\.(?=\S)", ". ", unicodedata.normalize("NFKC", text)).split())
    if not 0 < len(name) <= 80 or not all(c in " .,'’‘-‐()·・\u200c\u200d" or unicodedata.category(c)[0] in "LM" for c in name):
        raise HTTPException(422, "Please write your name with letters only, and keep it under 80 letters.")
    return name


def email_of(text: str) -> str:
    email = text.strip()
    if len(email) > 254 or not EMAIL.fullmatch(email):
        raise HTTPException(422, "Please check your email address. Something in it doesn’t look right.")
    return email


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
    # Visitors wait for Zernio in threads that the whole server shares, so only a few do it at once, and only
    # some of those for one clinician.
    inside: Counter = Counter()
    door = threading.Lock()

    @contextmanager
    def turn(user: str, alone: bool = False) -> Iterator[None]:
        """Room to ask Zernio. With `alone`, nobody else changes this person's bookings meanwhile."""
        busy = HTTPException(503, "Many people are booking right now. Please try again in a moment.")
        with door:
            if inside.total() >= 16 or inside[user] >= 6:
                raise busy
            inside[user] += 1
        try:
            if not alone:
                yield
            elif locks[user].acquire(timeout=10):
                try:
                    yield
                finally:
                    locks[user].release()
            else:
                raise busy
        finally:
            with door:
                inside[user] -= 1
                if not inside[user]:
                    del inside[user]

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
        earliest, latest = now + page["notice"] * 3600, now + page["days"] * 86400
        window = {"from": stamp(earliest), "to": stamp(latest)}
        found = held.zernio.call("POST", "/calendars/availability-queries", json={
            "participants": [{"accountId": a} for a in accounts_of(user, page)[1]],
            **window, "durationMinutes": minutes, "intervalMinutes": step, "roundTo": step, "method": "collective",
            "buffer": {"before": page["gap"], "after": page["gap"]},
            "defaultOpenHours": [{"days": [h["day"]], "timezone": page["timezone"], "start": h["start"], "end": h["end"]} for h in page["hours"]]})
        # That answer counts a calendar that cannot be read as free, and always does for Outlook.com. This one says
        # so, and reads Outlook's visits themselves when the calendar is named.
        read = held.zernio.call("POST", "/calendars/free-busy-queries", json={**window, "accounts": [
            {"accountId": account, **({"calendarIds": ["primary"]} if provider == "outlook" else {})}
            for provider, account in held.of(user).items()]})
        gap = page["gap"] * 60
        try:
            if any(one.get("error") or one["busy"] is None or any(c.get("error") for c in one["calendars"]) for one in read["data"]):
                raise CalendarError(0, UNREADABLE)
            busy = [(moment(b["start"]), moment(b["end"])) for one in read["data"] for b in one["busy"]]
            busy += store.just_booked(user, now - JUST_BOOKED)
            starts = sorted({moment(slot["from"]) for slot in found["timeSlots"]})
        except (KeyError, TypeError, ValueError) as error:
            raise CalendarError(0, "a time we cannot read") from error
        # Zernio keeps to these too. This is so that no answer of theirs can offer what the clinician didn't.
        return [s for s in starts if earliest <= s <= latest
                and not any(s < ends + gap and begins < s + minutes * 60 + gap for begins, ends in busy)]

    def failed(what: str, error: CalendarError, message: str) -> HTTPException:
        log.error("%s: %s", what, error)
        return HTTPException(502, message)

    def free(user: str, page: dict, visit: dict, request: Request) -> list[float]:
        limit({f"booking times {user}": 3000, f"booking times from {address_of(request)}": 200,
               "booking times": settings.calendar_daily_limit * 4}, CLOSED)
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
        calendars = held.of(user["id"])
        page = found and {**found["body"], "on": found["body"]["on"] and found["body"]["calendar"] in calendars}
        return {"page": page, "link": f"{home(request)}book/{found['slug']}" if found else "",
                "calendars": list(calendars)}

    @router.get("/api/booking")
    def read_page(request: Request, user: dict = Depends(me)) -> dict:
        return mine(user, request)

    @router.put("/api/booking")
    def save_page(body: Page, request: Request, user: dict = Depends(me)) -> dict:
        page = body.model_dump()
        if page["notice"] >= page["days"] * 24:
            raise HTTPException(422, "With these rules there is never a time to book. Let people book further ahead, or sooner.")
        if page["on"]:
            if page["calendar"] not in held.of(user["id"]):
                raise HTTPException(409, "Connect this calendar first, so that Sevawell knows when you’re free.")
            limit({f"booking page {user['id']}": 200}, "You’ve changed this many times today. Please try again tomorrow.")
            try:
                with turn(user["id"]):
                    ask(user["id"], page, page["types"][0]["minutes"])
            except CalendarError as error:
                if error.reason == UNREADABLE:
                    raise HTTPException(409, "One of the calendars shown in your Google Calendar or Outlook can’t be read, so Sevawell can’t "
                                             "tell when you’re free. Hide or remove it there, then try again.") from error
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
            with turn(user):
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
        visit, name, email = type_of(page, body.type), name_of(body.name), email_of(body.email)
        with turn(user, alone=True):
            start = chosen(body.start, free(user, page, visit, request))
            # Each booking sends an email from the clinician's calendar, so this cannot be used to send many.
            limits = {f"bookings from {address_of(request)}": 10, f"bookings by {email.lower()}": 4, f"bookings at {user}": 40}
            limit(limits, "No more visits can be booked online today. Please contact the clinic.")
            token, end = secrets.token_urlsafe(24), start + visit["minutes"] * 60
            event = {"accountId": accounts_of(user, page)[0], "title": f"{visit['name']}: {name}", "start": stamp(start), "end": stamp(end),
                     "timezone": page["timezone"], "participants": [{"email": email, "name": name}], "visibility": "private",
                     "description": f"Visit with {page['name']}.\n\nTo move or cancel it: {home(request)}visit/#"}
            if visit["video"]:
                event["conferencing"] = {"google": "google_meet", "outlook": "teams"}[page["calendar"]]
            saved = {"calendar": page["calendar"], "event": "", "asked": event, "slug": found["slug"], "type": visit, "name": name, "link": "",
                     "token": token}  # only until it is confirmed, so that we can go on asking after a restart
            try:
                booking = store.add_booking(user, token, start, end, saved)
            except ValueError as error:
                raise HTTPException(503, CLOSED) from error
            try:
                settle({"id": booking, "user": user, "starts": start, "ends": end, "body": saved})
            except HTTPException:
                if not store.find_booking(token):
                    store.give_back(list(limits))
                    raise
                # Nobody knows yet whether it worked. The time stays taken, and the patient's page asks again.
                ask_later()
        return {"token": token}

    def settle(found: dict) -> None:
        """Puts a new booking into the calendar. Asking again for the same one never makes a second visit, so this
        goes on until the answer is clear, and can be called again later."""
        saved, until = found["body"], time.time() + TRY_SECONDS
        while True:
            event = {**saved["asked"], "description": saved["asked"]["description"] + saved["token"]}
            try:
                made = held.zernio.call("POST", "/calendars/events", once=f"{found['id']}-{event.get('conferencing', 'plain')}", json=event)
                saved.update(event=made["id"], link=link_of(made) or "")
                break
            except (CalendarError, KeyError) as problem:
                error = problem if isinstance(problem, CalendarError) else CalendarError(0, "no id")
            if error.status == 400 and "conferencing" in event:
                # This mailbox has no Teams. The visit matters more than its link.
                log.error("A visit is booked without its call link: %s", error)
                del saved["asked"]["conferencing"]
                store.change_booking(found["user"], found["id"], found["starts"], found["ends"], saved, pending=True)
                continue
            if not saved.get("unsure") and (error.status in (0, 408) or error.status >= 500 or error.reason == "idempotency_conflict"):
                # From here on no refusal can tell us that an earlier try did not work.
                saved["unsure"] = True
                store.change_booking(found["user"], found["id"], found["starts"], found["ends"], saved, pending=True)
            wait = max(error.wait, 1)
            if not saved.get("unsure"):
                store.delete_booking(found["id"])
                raise failed("A visit could not be booked", error, "This time couldn’t be booked. Please try again in a moment.")
            if time.time() + wait + 15 > until:  # 15 seconds is the longest that one request takes
                raise failed("A visit is not confirmed yet", error, UNCONFIRMED)
            time.sleep(wait)
        for done in ("asked", "token", "unsure"):
            saved.pop(done, None)
        store.change_booking(found["user"], found["id"], found["starts"], found["ends"], saved)
        store.note_access(found["user"], "visit booked online")
        changed(found["user"])

    asking = threading.Lock()

    def ask_later() -> None:
        """Goes on asking about visits that are not confirmed, until each has an answer or has begun."""
        def ask_all() -> None:
            waits = iter((20, 60, 180))
            try:
                while True:
                    time.sleep(next(waits, 600))
                    pending = store.pending_bookings()
                    for saved in pending:
                        try:
                            booking_of(saved["token"])
                        except HTTPException:
                            pass  # settle has logged why
                    if not pending:
                        return
            finally:
                asking.release()
        if asking.acquire(blocking=False):
            threading.Thread(target=ask_all, daemon=True).start()

    def booking_of(token: str) -> dict:
        found = store.find_booking(token)
        if found and not found["body"]["event"]:
            with turn(found["user"], alone=True):
                found = store.find_booking(token)
                if found and not found["body"]["event"]:
                    if found["starts"] <= time.time():
                        raise HTTPException(409, "We couldn’t confirm this visit. Please contact the clinic.")
                    settle(found)
                    found = store.find_booking(token)
        if not found:
            raise HTTPException(404, GONE)
        return found

    def account_of(found: dict) -> str:
        """By calendar, since connecting the same one again can give it another id at Zernio."""
        return held.of(found["user"]).get(found["body"]["calendar"], "") if held.on() else ""

    def event_of(found: dict) -> dict:
        """The visit as it is in the calendar now: the clinician may have moved or deleted it there."""
        account = account_of(found)
        if not account:
            raise HTTPException(409, "This visit can’t be changed online any more. Please contact the clinic.")
        try:
            event = held.zernio.call("GET", f"/calendars/events/{found['body']['event']}", params={"accountId": account})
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
        with turn(found["user"]):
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
        with turn(user, alone=True):
            if event_of(found)["starts"] <= time.time():
                raise HTTPException(409, "This visit has already started, so it can’t be moved.")
            start = chosen(body.start, free(user, page, visit, request))
            end = start + visit["minutes"] * 60
            try:
                held.zernio.call("PATCH", f"/calendars/events/{saved['event']}", json={
                    "accountId": account_of(found), "start": stamp(start), "end": stamp(end)})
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
        with turn(found["user"], alone=True):
            saved = found["body"]
            if event_of(found)["starts"] <= time.time():
                raise HTTPException(409, "This visit has already started, so it can’t be cancelled here.")
            try:
                held.zernio.call("DELETE", f"/calendars/events/{saved['event']}", params={"accountId": account_of(found)})
            except CalendarError as error:
                if error.status != 404:
                    raise failed("A visit could not be cancelled", error, "Your visit couldn’t be cancelled. Please try again in a moment.") from error
            store.delete_booking(found["id"])
            store.note_access(found["user"], "visit cancelled online")
            changed(found["user"])
        return {"ok": True}

    if store.pending_bookings():
        ask_later()
    return router
