"""Signing in with a code sent by email. It works once, for ten minutes, in the browser that asked for it."""

import hmac
import logging
import secrets
import threading
import time
from typing import Optional

import httpx2 as httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from web.server.accounts import EMAIL, Tries, address_of, signed_in, start_session
from web.server.settings import Settings
from web.server.store import Store, clean_email

log = logging.getLogger("sevawell.codes")
COOKIE = "sevawell_code"
DEVICE = "sevawell_device"
DEVICE_SECONDS = 180 * 24 * 60 * 60
PATH = "/api/code"
SECONDS = 10 * 60
TRIES = 5
MAX_WAITING = 5_000

# What the "Sign-in code" workflow in Claritia starts on. It carries one detail, {{event.code}}.
EVENT = "sign_in_code"


class NotSent(Exception):
    """Holds a short reason for the server's log."""


class Ask(BaseModel):
    email: str = Field(max_length=254, pattern=EMAIL)


class Answer(BaseModel):
    code: str = Field(max_length=20)
    # The account that is open on the page, when its sign-in ran out.
    user: str = Field(default="", max_length=100)


class Key(BaseModel):
    key: str = Field(max_length=200, pattern=r"^\s*[A-Za-z0-9._-]{8,}\s*$")
    invite: str = Field(max_length=200)


class Sender:
    """Knows the Claritia key, which comes from the server's .env or from the owner's account page."""

    def __init__(self, settings: Settings, store: Optional[Store]) -> None:
        self.url, self.store = settings.claritia_url, store
        self.fixed = bool(settings.claritia_key)
        self.key = settings.claritia_key or (store.secret("claritia") if store else "")

    def on(self) -> bool:
        return bool(self.store and self.key)

    def use(self, key: str) -> None:
        self.store.set_secret("claritia", key)
        self.key = key


def send(url: str, key: str, email: str, code: str) -> None:
    """Claritia sends the email. Its words live in a transactional workflow there, which starts on this event."""
    try:
        answer = httpx.post(f"{url}/api/v1/events", timeout=20, headers={
            "Authorization": f"Bearer {key}", "User-Agent": "sevawell",
            "Idempotency-Key": secrets.token_urlsafe(16)}, json={
            "event": EVENT, "email": email, "properties": {"code": f"{code[:4]} {code[4:]}"}})
        found = answer.json()
    except (httpx.HTTPError, ValueError) as error:
        raise NotSent(type(error).__name__) from error
    if answer.status_code != 202:
        problem = found.get("error") if isinstance(found, dict) else None
        raise NotSent(f"{answer.status_code} {problem.get('code', '') if isinstance(problem, dict) else ''}".strip())
    # Claritia also says yes to an event whose workflow is a draft or missing, and then sends nothing.
    if found.get("draft") or not found.get("emails"):
        raise NotSent(f"no live workflow in Claritia starts on {EVENT}")
    if any(one.get("status") in ("skipped", "suppressed", "failed") for one in found["emails"]):
        raise NotSent("the address is blocked in Claritia")


def advice(problem: str) -> str:
    """What the owner can do about a test that failed."""
    if problem.startswith(("401", "403")):
        return "Claritia didn’t accept this key. Check that you copied all of it, and that it can send events."
    if problem.startswith(("404", "no live workflow")):
        return f"Claritia has no published email that starts on {EVENT} yet. Publish it, then try again."
    return f"Claritia couldn’t send the test code ({problem}). Check the email in Claritia, then try again."


def codes(sender: Sender, store: Optional[Store], code_matches) -> APIRouter:
    router = APIRouter()
    if not store:
        return router
    waiting: dict[str, dict] = {}
    lock = threading.Lock()
    trying: dict[str, dict] = {}  # a key that the owner is testing, by account
    tries = Tries()

    def ready() -> None:
        if not sender.on():
            raise HTTPException(404, "Sign-in codes are not on yet.")

    def owner(request: Request) -> dict:
        user = signed_in(request, store)
        if not user:
            raise HTTPException(401, "Please sign in.")
        if sender.fixed or not store.is_owner(user["id"]):
            raise HTTPException(403, "Only the person who set Sevawell up can change this.")
        return user

    @router.post("/api/codes-key")
    def try_key(body: Key, request: Request, user: dict = Depends(owner)) -> dict:
        """Emails the owner a code with a new key. Nothing changes until they type it back, so a key that
        cannot send never locks anybody out."""
        limits = {"invite": (user["id"], 10)}
        tries.check(**limits)
        if not code_matches(body.invite):
            tries.failed(**limits)
            raise HTTPException(403, "That invite code isn’t right.")
        if store.take({f"key tests {user['email']}": 20}):
            raise HTTPException(429, "Too many codes were sent today. Please try again tomorrow.")
        key, code = body.key.strip(), f"{secrets.randbelow(100_000_000):08}"
        try:
            send(sender.url, key, user["email"], code)
        except NotSent as error:
            raise HTTPException(502, advice(str(error))) from error
        with lock:
            trying[user["id"]] = {"key": key, "code": code, "tries": 0, "until": time.time() + SECONDS}
        return {"ok": True}

    @router.post("/api/codes-key/check")
    def use_key(body: Answer, request: Request, user: dict = Depends(owner)) -> dict:
        with lock:
            found = trying.get(user["id"])
            if not found or found["until"] < time.time() or found["tries"] >= TRIES:
                raise HTTPException(410, "That code has run out. Send a new one.")
            found["tries"] += 1
            if not hmac.compare_digest("".join(body.code.split()).encode(), found["code"].encode()):
                raise HTTPException(403, "That code isn’t right. Check the newest email, then try again.")
            del trying[user["id"]]
            sender.use(found["key"])
        store.note_access(user["id"], "email codes turned on", address=address_of(request))
        return {"ok": True}

    @router.post(PATH, dependencies=[Depends(ready)])
    def ask(body: Ask, request: Request, response: Response) -> dict:
        email, address = clean_email(body.email), address_of(request)
        if hmac.compare_digest(request.cookies.get(DEVICE, "").encode(), store.tag(f"device {email}").encode()):
            # Somebody who has signed in here before. Strangers asking for this email cannot use up their codes.
            limits = {f"code on own device {email}": 20}
        else:
            known = store.has_account(email)
            limits = {f"code {email} {address}": 10, f"code {email}": 20, f"code from {address}": 40,
                      "codes" if known else "codes for new people": 300 if known else 100}
        if store.take(limits):
            raise HTTPException(429, "Too many codes were sent today. Please try again tomorrow.")
        code, ticket = f"{secrets.randbelow(100_000_000):08}", secrets.token_urlsafe(32)
        try:
            send(sender.url, sender.key, email, code)
        except NotSent as error:
            log.error("A sign-in code could not be sent: %s", error)
            raise HTTPException(502, "We couldn’t send the email. Check the address, then try again in a moment.") from error
        now = time.time()
        with lock:
            for old in [t for t, w in waiting.items() if w["until"] < now]:
                del waiting[old]
            if len(waiting) >= MAX_WAITING:
                del waiting[next(iter(waiting))]
            waiting.pop(request.cookies.get(COOKIE, ""), None)
            waiting[ticket] = {"email": email, "code": code, "tries": 0, "until": now + SECONDS}
        response.set_cookie(COOKIE, ticket, max_age=SECONDS, path=PATH, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https")
        return {"ok": True}

    @router.post(f"{PATH}/check", dependencies=[Depends(ready)])
    def check(body: Answer, request: Request, response: Response) -> dict:
        typed = "".join(body.code.split())
        ticket = request.cookies.get(COOKIE, "")
        with lock:
            found = waiting.get(ticket)
            if not found or found["until"] < time.time():
                raise HTTPException(410, "That code has run out. Ask for a new one.")
            found["tries"] += 1
            right = hmac.compare_digest(typed.encode(), found["code"].encode())
            if right or found["tries"] >= TRIES:
                del waiting[ticket]
        if not right:
            if found["tries"] >= TRIES:
                raise HTTPException(410, "That code isn’t right, and it can’t be used any more. Ask for a new one.")
            raise HTTPException(401, "That code isn’t right. Check the newest email, then try again.")
        user = store.email_user(found["email"], body.user, address_of(request))
        if not user and body.user:
            raise HTTPException(409, "This account was deleted. Choose “Use another account” to start again.")
        if not user:
            raise HTTPException(429, "A lot of people joined today, so new accounts are closed for now. Please try again tomorrow.")
        store.note_access(user, "signed in", address=address_of(request))
        start_session(store, user, request, response)
        response.delete_cookie(COOKIE, path=PATH)
        response.set_cookie(DEVICE, store.tag(f"device {found['email']}"), max_age=DEVICE_SECONDS, path=PATH,
                            httponly=True, samesite="strict", secure=request.url.scheme == "https")
        return {"ok": True}

    return router
