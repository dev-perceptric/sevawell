"""Connects Google Calendar or Outlook through Zernio, and shows a person's visits.

Zernio holds the calendar sign-in, so no password or token ever reaches Sevawell. Each person has a
profile of their own there, under a random id. This module only reads. scheduling.py adds booked visits.
"""

import json
import logging
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from typing import Literal, Optional
from urllib.parse import quote

import httpx2 as httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from web.server.accounts import Tries, address_of, signed_in
from web.server.settings import Settings
from web.server.store import Store

log = logging.getLogger("sevawell.calendar")
LINK_SECONDS = 10 * 60
LOGIN_SECONDS = 3 * 60 * 60 + 10 * 60  # Zernio lets a sign-in that was opened finish for three hours
KEEP_SECONDS = 5 * 60  # the page asks every two minutes
DAY = 24 * 60 * 60
Provider = Literal["google", "outlook"]
PROVIDERS = {"google": "google", "outlook": "microsoft"}  # our names, and Zernio's
_CALL = re.compile(r"https://(?:[\w-]+\.)*(?:zoom\.us|zoomgov\.com|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com"
                   r"|webex\.com|doxy\.me|whereby\.com)/[^\s<>\"']+")


class CalendarError(Exception):
    """Holds a short reason for the server's log."""

    def __init__(self, status: int, reason: str, wait: str = "") -> None:
        super().__init__(f"{status} {reason}".strip())
        self.status, self.reason = status, reason
        self.wait = int(wait) if wait.isdecimal() else 0  # seconds until it may work


class Key(BaseModel):
    key: str = Field(max_length=200, pattern=r"^\s*[A-Za-z0-9._-]{8,}\s*$")
    invite: str = Field(max_length=200)


class Finish(BaseModel):
    state: str = Field(max_length=100)


def stamp(at: float) -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(at))


def moment(text: str) -> float:
    """Seconds, from a time that Zernio sent. One without an offset is UTC."""
    found = datetime.fromisoformat(text)
    return (found if found.tzinfo else found.replace(tzinfo=timezone.utc)).timestamp()


class Zernio:
    def __init__(self, url: str, key: str) -> None:
        self.url, self.key = url, key

    def call(self, method: str, path: str, once: str = "", **options) -> dict:
        """`once` names a request, so that sending it again does not do it twice."""
        try:
            answer = httpx.request(method, f"{self.url}/v2{path}", timeout=15, headers={
                "Authorization": f"Bearer {self.key}", "User-Agent": "sevawell", **({"Idempotency-Key": once} if once else {})}, **options)
            found = answer.json() if answer.content else {}
        except (httpx.HTTPError, ValueError) as error:
            raise CalendarError(0, type(error).__name__) from error
        if answer.status_code >= 400 or not isinstance(found, dict):
            problem = found.get("error") if isinstance(found, dict) else None
            raise CalendarError(answer.status_code, str(problem.get("code", ""))[:80] if isinstance(problem, dict) else "",
                                answer.headers.get("retry-after", ""))
        return found

    def profile(self, user: str, make: bool = True) -> str:
        """The id of this person's own profile. With `make`, makes it the first time."""
        name = f"sevawell-{user}"
        for found in self.call("GET", "/profiles", params={"externalId": name}).get("data", []):
            if found.get("externalId") == name:
                return found["id"]
        return self.call("POST", "/profiles", once=secrets.token_hex(16), json={
            "name": name, "externalId": name, "contentRetention": "none"})["id"] if make else ""

    def remove(self, account: str) -> None:
        """Zernio forgets the sign-in, and everything it kept for it."""
        try:
            self.call("DELETE", f"/accounts/{account}", once=secrets.token_hex(16), params={"purge": "true"})
        except CalendarError as error:
            if error.status != 404:
                raise


def _link(*places) -> Optional[str]:
    for place in places:
        found = _CALL.search(place) if isinstance(place, str) else None
        if found:
            return found[0].rstrip(".,;:)]")
    return None


def link_of(event: dict) -> Optional[str]:
    return _link((event.get("conferencing") or {}).get("url"), event.get("location"))


def visit_of(event: dict) -> Optional[dict]:
    mine = next((p for p in event.get("participants") or [] if p.get("self")), {})
    start, end = str(event.get("start") or ""), str(event.get("end") or "")
    if event.get("status") == "cancelled" or mine.get("status") == "declined" or not (start and end):
        return None
    all_day = event.get("allDay") is True
    if all_day:
        # Without a time zone, so the browser reads a whole day as a day where this person is.
        start, end = f"{start[:10]}T00:00:00", f"{end[:10]}T00:00:00"
    visit = {"id": str(event.get("id", "")), "title": str(event.get("title") or "")[:200], "start": start, "end": end, "is_all_day": all_day}
    link = link_of(event)
    return {**visit, "meeting_url": link} if link else visit


def read_visits(zernio: Zernio, account: str) -> tuple[list[dict], bool]:
    """Yesterday to three days from now, and whether the list is fresh."""
    now = time.time()
    found = zernio.call("GET", "/calendars/events", params={
        "accountId": account, "from": stamp(now - DAY), "to": stamp(now + 3 * DAY), "limit": 200})
    visits = [v for v in map(visit_of, found.get("data", [])) if v]
    for visit in visits:
        moment(visit["start"])  # A time we cannot read counts as a calendar we cannot read.
    return visits, not found.get("stale") and not (found.get("pagination") or {}).get("hasMore")


class Calendars:
    """What is connected, by person. Kept encrypted beside the accounts, where a page cannot write to it."""

    def __init__(self, settings: Settings, store: Optional[Store]) -> None:
        self.url, self.store = settings.zernio_url, store
        self.key = store.secret("zernio") if store else ""
        # Sign-in links by their state: who opened it, which connection it is at Zernio, and until when it counts.
        # Saved, so that a restart does not leave a sign-in at Zernio that nobody knows about.
        links = store.secret("calendar sign-ins") if store else ""
        self.links: dict[str, dict] = json.loads(links) if links else {}
        self.leaving: set[str] = set()  # people whose account is being deleted
        self.reading: set[str] = set()
        self.kept: dict[str, tuple[float, dict]] = {}
        self.lock = threading.Lock()

    def on(self) -> bool:
        return bool(self.key)

    @property
    def zernio(self) -> Zernio:
        return Zernio(self.url, self.key)

    def use(self, key: str) -> None:
        # Making a profile shows that the key may do what connecting a calendar needs.
        zernio = Zernio(self.url, key)
        made = zernio.profile(f"setup-{secrets.token_hex(6)}")
        zernio.call("DELETE", f"/profiles/{made}", once=secrets.token_hex(16))
        self.store.set_secret("zernio", key)
        self.key = key
        self.kept.clear()

    def of(self, user: str) -> dict:
        saved = self.store.secret(f"calendar {user}")
        return json.loads(saved) if saved else {}

    def change(self, user: str, provider: str, account: str, only: str = "") -> Optional[str]:
        """Returns what was connected before, or None if nothing changed. With `only`, changes nothing if that
        is not it any more."""
        with self.lock:
            mine = self.of(user)
            before = mine.pop(provider, "")
            if (only and before != only) or (account and user in self.leaving):
                return None
            if account:
                mine[provider] = account
            self.store.set_secret(f"calendar {user}", json.dumps(mine) if mine else "")
            self.kept.pop(user, None)
        return before

    def save_links(self) -> None:
        self.store.set_secret("calendar sign-ins", json.dumps(self.links) if self.links else "")

    def accounts(self, link: dict) -> Optional[list[str]]:
        """The sign-ins somebody gave through this link. None while they still can."""
        try:
            found = self.zernio.call("GET", f"/connections/{link['connection']}")
        except CalendarError as error:
            if error.status != 404:
                raise
            return []
        if found.get("status") == "connected":
            return found.get("accountIds") or []
        return [] if found.get("status") == "failed" or time.time() > link["began"] + LOGIN_SECONDS else None

    def end(self, which, stolen: bool = False) -> None:
        """Ends these links, and any sign-in somebody gave through them. Looks again later if Zernio fails, or
        if the sign-in is still open. With `stolen`, also ends a calendar that is in use: it is somebody else's."""
        now = time.time()
        with self.lock:
            due = {state: link for state, link in self.links.items() if which(link)}
            for link in due.values():
                link.update(over=True, until=now + 10 * 60)
            if due:
                self.save_links()
        for state, link in due.items():
            try:
                given = self.accounts(link)
                for account in given or []:
                    if stolen:
                        self.change(link["user"], link["provider"], "", only=account)
                    # Signing in again to the same calendar gives the same account, which is then in use.
                    if account not in self.of(link["user"]).values():
                        self.zernio.remove(account)
            except CalendarError as error:
                log.error("A calendar sign-in could not be ended at Zernio: %s", error)
                continue
            if given is not None:
                with self.lock:
                    self.links.pop(state, None)
                    self.save_links()

    def sweep(self) -> None:
        """Ends links that ran out. Somebody may have agreed at Google and never come back."""
        now = time.time()
        with self.lock:
            finished = [state for state, link in self.links.items() if link["done"] and not link["over"] and link["until"] < now]
            for state in finished:
                del self.links[state]
            if finished:
                self.save_links()
        self.end(lambda link: link["until"] < now)

    def forget(self, user: str) -> None:
        """For an account that is being deleted. That must work even when Zernio does not."""
        if not self.on():
            return
        with self.lock:
            self.leaving.add(user)
        mine = set(self.of(user).values())
        self.end(lambda link: link["user"] == user)
        try:
            profile = self.zernio.profile(user, make=False)
            if profile:
                mine |= {a["id"] for a in self.zernio.call("GET", "/accounts", params={"profileId": profile}).get("data", [])}
            for account in mine:
                self.zernio.remove(account)
            if profile:
                self.zernio.call("DELETE", f"/profiles/{profile}", once=secrets.token_hex(16))
        except CalendarError as error:
            log.error("The calendars of a deleted account could not all be ended at Zernio: %s", error)
        with self.lock:
            self.kept.pop(user, None)

    def visits(self, user: str) -> tuple[list[dict], list[str]]:
        """Everything coming up, and which calendars could not be read."""
        visits, failed = [], []
        for provider, account in self.of(user).items():
            try:
                found, fresh = read_visits(self.zernio, account)
                visits += found
                if not fresh:
                    failed.append(provider)
            except (CalendarError, ValueError) as error:
                failed.append(provider)
                if isinstance(error, CalendarError) and self.ended(account, error):
                    # Access was taken back at Google or Microsoft. The home page then offers to connect again.
                    self.drop(user, provider, account)
                else:
                    log.error("A %s calendar could not be read: %s", provider, error if isinstance(error, CalendarError) else "a time")
        return sorted(visits, key=lambda v: moment(v["start"])), failed

    def ended(self, account: str, why: CalendarError) -> bool:
        if why.status not in (400, 401, 403, 404, 409, 410, 412):
            return False
        if why.reason == "account_scope_missing":
            return True
        try:
            found = self.zernio.call("GET", f"/accounts/{account}")
            return found.get("status") == "disconnected" or found.get("needsReconnection") is True
        except CalendarError as error:
            return error.status == 404

    def drop(self, user: str, provider: str, account: str) -> None:
        if self.change(user, provider, "", only=account) is None:
            return
        try:
            self.zernio.remove(account)
        except CalendarError as error:
            log.error("An ended calendar could not be removed from Zernio: %s", error)


def calendars(held: Calendars, settings: Settings, store: Optional[Store], code_matches) -> APIRouter:
    router = APIRouter()
    if not store:
        return router
    tries = Tries()

    def me(request: Request) -> dict:
        user = signed_in(request, store)
        if not user:
            raise HTTPException(401, "Please sign in.")
        return user

    def ready(user: dict = Depends(me)) -> dict:
        if not held.on():
            raise HTTPException(404, "Calendars are not connected on this server yet.")
        return user

    @router.post("/api/calendar-key")
    def use_key(body: Key, request: Request, user: dict = Depends(me)) -> dict:
        if not store.is_owner(user["id"]):
            raise HTTPException(403, "Only the person who set Sevawell up can change this.")
        limits = {"invite": (user["id"], 10)}
        tries.check(**limits)
        if not code_matches(body.invite):
            tries.failed(**limits)
            raise HTTPException(403, "That invite code isn’t right.")
        try:
            held.use(body.key.strip())
        except CalendarError as error:
            log.error("The Zernio key could not be used: %s", error)
            if error.status in (401, 403):
                raise HTTPException(502, "Zernio didn’t accept this key. Check that you copied all of it, and that it has full access.") from error
            if error.status == 402:
                raise HTTPException(502, "Zernio needs a payment method first. Add one in your Zernio account, then try again.") from error
            raise HTTPException(502, "Zernio couldn’t set up the calendars. Please try again in a moment.") from error
        store.note_access(user["id"], "calendars turned on", address=address_of(request))
        return {"ok": True}

    @router.get("/api/calendar")
    def connected(user: dict = Depends(me)) -> dict:
        mine = held.of(user["id"]) if held.on() else {}
        return {"on": held.on(), **{provider: provider in mine for provider in PROVIDERS}}

    @router.post("/api/calendar/finish")
    def finish(body: Finish, request: Request) -> dict:
        """The browser comes back here from Google or Microsoft. It has to be the one that left. If it is not,
        somebody was sent another person's link, so the sign-in they just gave is ended."""
        user = signed_in(request, store)
        ran_out = HTTPException(410, "This link has run out. Start again from Sevawell.")
        with held.lock:
            link = held.links.get(body.state)
            theirs = bool(link and user and link["user"] == user["id"])
            fresh = theirs and not link["done"] and not link["over"] and link["until"] > time.time()
            if fresh:
                link["done"] = True
                held.save_links()
        if link and not theirs:
            held.end(lambda other: other is link, stolen=True)
        elif link and not fresh:
            held.end(lambda other: other is link)
        if not user:
            raise HTTPException(401, "Please sign in.")
        if not fresh:
            raise ran_out
        problem = "The calendar wasn’t connected. You can try again from Sevawell."
        account = ""
        try:
            account = next(iter(held.accounts(link) or []), "") if held.on() else ""
            if account:
                # Google lets people untick the calendar on its screen.
                held.zernio.call("GET", "/calendars", params={"accountId": account})
        except CalendarError as error:
            log.error("A new calendar could not be checked: %s", error)
            if error.reason == "account_scope_missing":
                account, problem = "", "Sevawell wasn’t allowed to see the calendar. Please try again, and leave the calendar box ticked."
        before = held.change(user["id"], link["provider"], account) if account else None
        if before is None:
            held.end(lambda other: other is link)
            raise HTTPException(409, problem)
        if link["over"]:  # It was ended for one of the reasons above while we were asking.
            held.drop(user["id"], link["provider"], account)
            raise ran_out
        store.note_access(user["id"], f"{link['provider']} calendar connected", address=address_of(request))
        if before and before != account:
            try:
                held.zernio.remove(before)
            except CalendarError as error:
                log.error("An old calendar could not be disconnected from Zernio: %s", error)
        return {"provider": link["provider"]}

    @router.post("/api/calendar/{provider}")
    def connect(provider: Provider, request: Request, user: dict = Depends(ready)) -> dict:
        if store.take({f"calendar links {user['email']}": 20, "calendars": settings.calendar_daily_limit}):
            raise HTTPException(429, "You’ve tried this many times today. Please try again tomorrow.")
        held.sweep()
        held.end(lambda link: link["user"] == user["id"] and not link["done"])
        state = secrets.token_urlsafe(24)
        home = f"https://{settings.app_domain}/" if settings.app_domain else f"{request.base_url}app/"
        try:
            link = held.zernio.call("POST", "/connections", json={
                "platform": PROVIDERS[provider], "profileId": held.zernio.profile(user["id"]), "scopes": ["calendar"],
                "redirectUrl": f"{home}?calendar={quote(state)}", "welcome": True, "brandName": "Sevawell"})
            url, connection = link["authUrl"], link["id"]
        except (CalendarError, KeyError) as error:
            log.error("A calendar link could not be made: %s", error)
            raise HTTPException(502, "The calendar sign-in couldn’t be opened. Please try again in a moment.") from error
        with held.lock:
            now = time.time()
            held.links[state] = {"user": user["id"], "provider": provider, "connection": connection, "began": now,
                                 "until": now + LINK_SECONDS, "done": False, "over": False}
            held.save_links()
        return {"url": url}

    @router.delete("/api/calendar/{provider}")
    def disconnect(provider: Provider, request: Request, user: dict = Depends(ready)) -> dict:
        account = held.of(user["id"]).get(provider)
        if account:
            try:
                held.zernio.remove(account)
            except CalendarError as error:
                log.error("A calendar could not be disconnected: %s", error)
                raise HTTPException(502, "The calendar couldn’t be disconnected. Please try again in a moment.") from error
            held.change(user["id"], provider, "", only=account)
            store.note_access(user["id"], f"{provider} calendar disconnected", address=address_of(request))
        return {"ok": True}

    @router.get("/api/calendar/visits")
    def visits(user: dict = Depends(me)) -> dict:
        """`connected` is false when the home page should offer to connect a calendar. `unread` names the ones
        that could not be read, so that a day is never called clear when we don't know."""
        who = user["id"]
        if not held.on():
            raise HTTPException(404, "Calendars are not connected on this server yet.")
        held.sweep()
        mine = held.of(who)
        if not mine:
            return {"connected": False, "visits": [], "unread": []}
        now, (until, answer) = time.time(), held.kept.get(who, (0, None))
        if until > now:
            return answer
        with held.lock:
            busy = who in held.reading
            held.reading.add(who)
        if busy:
            if answer:
                return answer
            raise HTTPException(503, "Your calendar is still being read. Please try again in a moment.")
        try:
            for _ in mine:
                if store.take({f"calendar {user['email']}": 200, "calendars": settings.calendar_daily_limit}):
                    if answer:
                        return answer
                    raise HTTPException(429, "Your calendar can’t be read again today. It starts again at midnight UTC.")
            found, unread = held.visits(who)
            if not held.of(who):
                return {"connected": False, "visits": [], "unread": []}
            if unread and not found:
                if answer:
                    return answer
                raise HTTPException(502, "Your calendar couldn’t be read. Sevawell will try again soon.")
            new = {"connected": True, "visits": found, "unread": unread}
            with held.lock:
                held.kept = {other: k for other, k in held.kept.items() if k[0] > now - DAY / 4}
                # Nothing is kept for somebody who disconnected a calendar or left while we were reading.
                if not unread and held.of(who) == mine and who not in held.leaving:
                    held.kept[who] = (now + KEEP_SECONDS, new)
            return new
        finally:
            with held.lock:
                held.reading.discard(who)

    return router
