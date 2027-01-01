"""Signing in with a code sent by email. It works once, for ten minutes, in the browser that asked for it."""

import hmac
import logging
import secrets
import sys
import threading
import time
from typing import Optional

import httpx2 as httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from web.server.accounts import EMAIL, address_of, start_session
from web.server.settings import Settings, from_env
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


def send(settings: Settings, email: str, code: str) -> None:
    """Claritia sends the email. Its words live in a transactional workflow there, which starts on this event."""
    try:
        answer = httpx.post(f"{settings.claritia_url}/api/v1/events", timeout=20, headers={
            "Authorization": f"Bearer {settings.claritia_key}", "User-Agent": "sevawell",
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


def codes(settings: Settings, store: Optional[Store]) -> APIRouter:
    router = APIRouter()
    if not (store and settings.codes_on):
        return router
    waiting: dict[str, dict] = {}
    lock = threading.Lock()

    @router.post(PATH)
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
            send(settings, email, code)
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

    @router.post(f"{PATH}/check")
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


def main() -> int:
    """python -m web.server.codes EMAIL sends a test code. install.sh uses it before it turns codes on."""
    try:
        send(from_env(), sys.argv[1], "12345678")
    except NotSent as error:
        print(f"Claritia did not send it: {error}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
