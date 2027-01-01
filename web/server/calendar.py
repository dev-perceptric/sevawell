"""Shows a person's visits from Google Calendar or Outlook, through Composio.

Composio holds the calendar sign-in, so no password or token ever reaches Sevawell. Composio knows
people here by a random id. We only ever send it reads, and ask for titles, times and call links.
"""

import json
import logging
import re
import secrets
import threading
import time
from typing import Literal, Optional

import httpx2 as httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from web.server.accounts import Tries, address_of, signed_in
from web.server.settings import Settings
from web.server.store import Store

log = logging.getLogger("sevawell.calendar")
NAME = "Sevawell visits"  # of our two sign-in setups at Composio, so a second try finds the first ones
LINK_SECONDS = 10 * 60
KEEP_SECONDS = 5 * 60  # Composio counts every request, and the page asks every two minutes
DAY = 24 * 60 * 60
Provider = Literal["google", "outlook"]
# Google's smallest scope that Composio offers can also edit. Sevawell never sends an edit.
PROVIDERS = {
    "google": {"toolkit": "googlecalendar", "scopes": ["https://www.googleapis.com/auth/calendar.events"]},
    "outlook": {"toolkit": "outlook", "scopes": ["Calendars.Read", "offline_access", "User.Read"]},
}
_CALL = re.compile(r"https://(?:[\w-]+\.)*(?:zoom\.us|zoomgov\.com|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com"
                   r"|webex\.com|doxy\.me|whereby\.com)/[^\s<>\"']+")


class CalendarError(Exception):
    """Holds a short reason for the server's log."""

    def __init__(self, status: int, reason: str) -> None:
        super().__init__(f"{status} {reason}".strip())
        self.status = status


class Key(BaseModel):
    key: str = Field(max_length=200, pattern=r"^\s*[A-Za-z0-9._-]{8,}\s*$")
    invite: str = Field(max_length=200)


class Finish(BaseModel):
    state: str = Field(max_length=100)


class Composio:
    def __init__(self, url: str, key: str) -> None:
        self.url, self.key = url, key

    def call(self, method: str, path: str, **options) -> dict:
        try:
            answer = httpx.request(method, f"{self.url}/api/v3{path}", timeout=15, headers={
                "x-api-key": self.key, "User-Agent": "sevawell"}, **options)
            found = answer.json()
        except (httpx.HTTPError, ValueError) as error:
            raise CalendarError(0, type(error).__name__) from error
        if answer.status_code >= 400 or not isinstance(found, dict):
            problem = found.get("error") if isinstance(found, dict) else None
            raise CalendarError(answer.status_code, str(problem.get("slug", "")) if isinstance(problem, dict) else "")
        return found

    def setup(self, provider: str) -> str:
        """The id of our sign-in setup for this kind of calendar. Makes it the first time."""
        toolkit, scopes = PROVIDERS[provider]["toolkit"], PROVIDERS[provider]["scopes"]
        for found in self.call("GET", "/auth_configs", params={"toolkit_slug": toolkit, "search": NAME}).get("items", []):
            if found.get("name") == NAME and found.get("status", "ENABLED") == "ENABLED":
                return found["id"]
        return self.call("POST", "/auth_configs", json={"toolkit": {"slug": toolkit}, "auth_config": {
            "type": "use_composio_managed_auth", "name": NAME, "credentials": {"scopes": scopes}}})["auth_config"]["id"]

    def read(self, account: str, user: str, url: str, query: dict, headers: Optional[dict] = None) -> dict:
        given = [{"name": k, "value": str(v), "type": "query"} for k, v in query.items()]
        given += [{"name": k, "value": v, "type": "header"} for k, v in (headers or {}).items()]
        found = self.call("POST", "/tools/execute/proxy", json={
            "connected_account_id": account, "user_id": user, "endpoint": url, "method": "GET", "parameters": given})
        if found.get("status") != 200 or not isinstance(found.get("data"), dict):
            raise CalendarError(int(found.get("status") or 0), "from the calendar")
        return found["data"]


def _link(*places) -> Optional[str]:
    for place in places:
        found = _CALL.search(place) if isinstance(place, str) else None
        if found:
            return found[0].rstrip(".,;:)]")
    return None


def _visit(event: dict, title: str, start: str, end: str, all_day: bool, link: Optional[str]) -> Optional[dict]:
    if not (start and end):
        return None
    visit = {"id": str(event.get("id", "")), "title": title[:200], "start": start, "end": end, "is_all_day": all_day}
    return {**visit, "meeting_url": link} if link else visit


def from_google(event: dict) -> Optional[dict]:
    mine = next((a for a in event.get("attendees") or [] if a.get("self")), {})
    if event.get("status") == "cancelled" or mine.get("responseStatus") == "declined":
        return None
    start, end = event.get("start") or {}, event.get("end") or {}
    all_day = "date" in start
    # Without a time zone, so the browser reads a whole day as a day where this person is.
    begins, ends = ((f"{x['date']}T00:00:00" if x.get("date") else "") if all_day else x.get("dateTime", "") for x in (start, end))
    return _visit(event, event.get("summary") or "", begins, ends, all_day, _link(event.get("hangoutLink"), event.get("location")))


def from_outlook(event: dict) -> Optional[dict]:
    if event.get("isCancelled") or (event.get("responseStatus") or {}).get("response") == "declined":
        return None
    all_day = event.get("isAllDay") is True
    begins, ends = ((event.get(x) or {}).get("dateTime", "")[:19] for x in ("start", "end"))
    return _visit(event, event.get("subject") or "", begins and begins + ("" if all_day else "Z"), ends and ends + ("" if all_day else "Z"),
                  all_day, _link((event.get("onlineMeeting") or {}).get("joinUrl"), (event.get("location") or {}).get("displayName")))


def read_visits(composio: Composio, provider: str, account: str, user: str) -> list[dict]:
    now = time.time()
    since, until = (time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now + days * DAY)) for days in (-1, 3))
    if provider == "google":
        # With maxAttendees=1, Google leaves out everybody except the person whose calendar it is.
        found = composio.read(account, user, "https://www.googleapis.com/calendar/v3/calendars/primary/events", {
            "timeMin": since, "timeMax": until, "singleEvents": "true", "orderBy": "startTime", "maxResults": 100, "maxAttendees": 1,
            "fields": "items(id,status,summary,start,end,location,hangoutLink,attendees(self,responseStatus))"})
        visits = [from_google(e) for e in found.get("items", [])]
    else:
        found = composio.read(account, user, "https://graph.microsoft.com/v1.0/me/calendarView", {
            "startDateTime": since, "endDateTime": until, "$top": 100, "$orderby": "start/dateTime",
            "$select": "id,subject,start,end,isAllDay,isCancelled,responseStatus,onlineMeeting,location"},
            {"Prefer": 'outlook.timezone="UTC"'})
        visits = [from_outlook(e) for e in found.get("value", [])]
    return [v for v in visits if v]


class Calendars:
    """What is connected, by person. Kept encrypted beside the accounts, where a page cannot write to it."""

    def __init__(self, settings: Settings, store: Optional[Store]) -> None:
        self.url, self.store = settings.composio_url, store
        saved = store.secret("composio") if store else ""
        self.setup = json.loads(saved) if saved else {}
        # Sign-in links by their state: who opened it, for which account at Composio, and until when it counts.
        # Saved, so that a restart does not leave a sign-in at Composio that nobody knows about.
        links = store.secret("calendar links") if store else ""
        self.links: dict[str, dict] = json.loads(links) if links else {}
        self.leaving: set[str] = set()  # people whose account is being deleted
        self.reading: set[str] = set()
        self.kept: dict[str, tuple[float, dict]] = {}
        self.lock = threading.Lock()

    def on(self) -> bool:
        return bool(self.setup)

    @property
    def composio(self) -> Composio:
        return Composio(self.url, self.setup["key"])

    def use(self, key: str) -> None:
        composio = Composio(self.url, key)
        setup = {"key": key, **{provider: composio.setup(provider) for provider in PROVIDERS}}
        self.store.set_secret("composio", json.dumps(setup))
        self.setup = setup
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
        self.store.set_secret("calendar links", json.dumps(self.links) if self.links else "")

    def end(self, which) -> None:
        """Ends these links, and any sign-in somebody gave through them. Tries again later if Composio fails."""
        now = time.time()
        with self.lock:
            due = {state: link for state, link in self.links.items() if which(link)}
            for link in due.values():
                link.update(over=True, until=now + 60 * 60)
            if due:
                self.save_links()
        for state, link in due.items():
            self.change(link["user"], link["provider"], "", only=link["account"])
            try:
                self.remove(link["account"])
            except CalendarError as error:
                log.error("A calendar sign-in could not be ended at Composio: %s", error)
                continue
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

    def remove(self, account: str) -> None:
        """Composio forgets the sign-in, and tells Google or Microsoft to end it."""
        try:
            self.composio.call("DELETE", f"/connected_accounts/{account}", params={"revoke_on_delete": "true"})
        except CalendarError as error:
            if error.status != 404:
                raise

    def forget(self, user: str) -> None:
        """For an account that is being deleted. That must work even when Composio does not."""
        if not self.on():
            return
        with self.lock:
            self.leaving.add(user)
        self.end(lambda link: link["user"] == user)
        for provider, account in self.of(user).items():
            try:
                self.remove(account)
            except CalendarError as error:
                log.error("A %s calendar could not be disconnected from Composio: %s", provider, error)
        with self.lock:
            self.kept.pop(user, None)

    def visits(self, user: str) -> tuple[list[dict], list[str]]:
        """Everything coming up, and which calendars could not be read."""
        visits, failed = [], []
        for provider, account in self.of(user).items():
            try:
                visits += read_visits(self.composio, provider, account, user)
            except CalendarError as error:
                failed.append(provider)
                if error.status not in (400, 401, 403, 404, 410):
                    log.error("A %s calendar could not be read: %s", provider, error)
                elif self.ended(account):
                    # Access was taken back at Google or Microsoft. The home page then offers to connect again.
                    self.change(user, provider, "", only=account)
                else:
                    log.error("A %s calendar refused us: %s", provider, error)
        return sorted(visits, key=lambda v: v["start"]), failed

    def ended(self, account: str) -> bool:
        try:
            return self.composio.call("GET", f"/connected_accounts/{account}").get("status") != "ACTIVE"
        except CalendarError as error:
            return error.status == 404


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
            log.error("The Composio key could not be used: %s", error)
            if error.status in (401, 403):
                raise HTTPException(502, "Composio didn’t accept this key. Check that you copied all of it, and that it has full access.") from error
            raise HTTPException(502, "Composio couldn’t set up the calendars. Please try again in a moment.") from error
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
            held.end(lambda other: other is link)
        if not user:
            raise HTTPException(401, "Please sign in.")
        if not fresh:
            raise ran_out
        try:
            active = held.on() and held.composio.call("GET", f"/connected_accounts/{link['account']}").get("status") == "ACTIVE"
        except CalendarError as error:
            log.error("A new calendar could not be checked: %s", error)
            active = False
        before = held.change(user["id"], link["provider"], link["account"]) if active else None
        if before is None:
            held.end(lambda other: other is link)
            raise HTTPException(409, "The calendar wasn’t connected. You can try again from Sevawell.")
        if link["over"]:  # It was ended for one of the reasons above while we were asking.
            held.change(user["id"], link["provider"], "", only=link["account"])
            raise ran_out
        store.note_access(user["id"], f"{link['provider']} calendar connected", address=address_of(request))
        if before and before != link["account"]:
            try:
                held.remove(before)
            except CalendarError as error:
                log.error("An old calendar could not be disconnected from Composio: %s", error)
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
            link = held.composio.call("POST", "/connected_accounts/link", json={
                "auth_config_id": held.setup[provider], "user_id": user["id"], "callback_url": f"{home}?calendar={state}"})
            url, account = link["redirect_url"], link["connected_account_id"]
        except (CalendarError, KeyError) as error:
            log.error("A calendar link could not be made: %s", error)
            raise HTTPException(502, "The calendar sign-in couldn’t be opened. Please try again in a moment.") from error
        with held.lock:
            held.links[state] = {"user": user["id"], "provider": provider, "account": account, "until": time.time() + LINK_SECONDS,
                                 "done": False, "over": False}
            held.save_links()
        return {"url": url}

    @router.delete("/api/calendar/{provider}")
    def disconnect(provider: Provider, request: Request, user: dict = Depends(ready)) -> dict:
        account = held.of(user["id"]).get(provider)
        if account:
            try:
                held.remove(account)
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
