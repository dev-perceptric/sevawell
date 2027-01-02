"""The second sign-in step: a code from an authenticator app (RFC 6238), after the password or the emailed code.

Somebody who passed the first step gets a ticket in a cookie, and no session until the second one is right too.
"""

import base64
import hashlib
import hmac
import secrets
import struct
import threading
import time
from typing import Optional
from urllib.parse import quote

import segno
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from web.server.accounts import Tries, address_of, signed_in, start_session
from web.server.store import Store

COOKIE = "sevawell_second"
PATH = "/api/second"
SECONDS = 10 * 60
STEP = 30
SPARE_CODES = 8


class Code(BaseModel):
    code: str = Field(max_length=40)


def code_at(secret: str, step: int) -> str:
    digest = hmac.digest(base64.b32decode(secret), struct.pack(">Q", step), "sha1")
    at = digest[-1] & 15
    return f"{(struct.unpack('>I', digest[at:at + 4])[0] & 0x7FFFFFFF) % 1_000_000:06}"


def matching_step(secret: str, typed: str, after: int) -> Optional[int]:
    """The time step this code belongs to. One step early or late is fine, and a used code is not."""
    now = int(time.time()) // STEP
    for step in (now, now - 1, now + 1):
        if step > after and hmac.compare_digest(code_at(secret, step).encode(), typed.encode()):
            return step
    return None


def _spare(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


class SecondStep:
    def __init__(self, store: Optional[Store]) -> None:
        self.store = store
        self._waiting: dict[str, tuple[str, float]] = {}
        self._new: dict[str, tuple[str, float]] = {}  # a secret that somebody is setting up, by account
        self._lock = threading.Lock()
        self._tries = Tries()

    def sign_in(self, user: str, request: Request, response: Response) -> dict:
        """The end of every first step."""
        if not self.store.second_step(user):
            self.store.note_access(user, "signed in", address=address_of(request))
            start_session(self.store, user, request, response)
            return {"ok": True}
        ticket, now = secrets.token_urlsafe(32), time.time()
        with self._lock:
            self._waiting = {t: w for t, w in self._waiting.items() if w[1] > now and w[0] != user}
            self._waiting[ticket] = (user, now + SECONDS)
        response.set_cookie(COOKIE, ticket, max_age=SECONDS, path=PATH, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https")
        return {"ok": True, "second": True}

    def _accept(self, user: str, typed: str) -> str:
        """Returns what was used: "app", "spare" or ''. Each code works once."""
        # Counted by account: whoever is here already passed the first step.
        limits = {"second": (user, 10)}
        with self._lock:
            self._tries.check(**limits)
            held = self.store.second_step(user)
            typed = "".join(typed.split()).replace("-", "").lower()
            if held:
                step = matching_step(held["secret"], typed, held["last"]) if len(typed) == 6 else None
                if step is not None:
                    self.store.set_second_step(user, {**held, "last": step})
                    return "app"
                if _spare(typed) in held["spare"]:
                    self.store.set_second_step(user, {**held, "spare": [s for s in held["spare"] if s != _spare(typed)]})
                    return "spare"
            self._tries.failed(**limits)
        return ""

    def routes(self) -> APIRouter:
        router, store = APIRouter(), self.store
        if not store:
            return router

        def me(request: Request) -> dict:
            user = signed_in(request, store)
            if not user:
                raise HTTPException(401, "Please sign in.")
            return user

        @router.post(PATH)
        def second(body: Code, request: Request, response: Response) -> dict:
            ticket = request.cookies.get(COOKIE, "")
            user, until = self._waiting.get(ticket, ("", 0.0))
            if until < time.time():
                raise HTTPException(410, "That took a little too long. Please sign in again from the start.")
            used = self._accept(user, body.code)
            if not used:
                raise HTTPException(401, "That code isn’t right. Wait for a new one in your app, then try again.")
            with self._lock:
                self._waiting.pop(ticket, None)
            store.note_access(user, "signed in" if used == "app" else "signed in with a spare code", address=address_of(request))
            start_session(store, user, request, response)
            response.delete_cookie(COOKIE, path=PATH)
            return {"ok": True}

        @router.get(f"{PATH}/state")
        def state(request: Request) -> dict:
            held = store.second_step(me(request)["id"])
            return {"on": bool(held), "spare": len(held["spare"]) if held else 0}

        @router.post(f"{PATH}/new")
        def new(request: Request) -> dict:
            user = me(request)
            if store.second_step(user["id"]):
                raise HTTPException(409, "The second step is already on.")
            secret, now = base64.b32encode(secrets.token_bytes(20)).decode(), time.time()
            with self._lock:
                self._new = {u: n for u, n in self._new.items() if n[1] > now}
                self._new[user["id"]] = (secret, now + SECONDS)
            address = f"otpauth://totp/Sevawell:{quote(user['email'])}?secret={secret}&issuer=Sevawell"
            return {"secret": secret, "picture": segno.make(address, error="m").svg_data_uri(scale=5, border=2, light="white")}

        @router.post(f"{PATH}/on")
        def turn_on(body: Code, request: Request) -> dict:
            """Only after one right code, so nobody is locked out by a picture that did not scan."""
            user = me(request)
            secret, until = self._new.get(user["id"], ("", 0.0))
            if until < time.time():
                raise HTTPException(410, "That took a little too long. Please start again.")
            step = matching_step(secret, "".join(body.code.split()), 0)
            if step is None:
                raise HTTPException(403, "That code isn’t right. Wait for a new one in your app, then try again.")
            codes = [secrets.token_hex(5) for _ in range(SPARE_CODES)]
            store.set_second_step(user["id"], {"secret": secret, "last": step, "spare": [_spare(c) for c in codes]})
            self._new.pop(user["id"], None)
            # Whoever else holds a sign-in got it without the second step.
            store.end_other_sessions(user["id"], request.cookies.get("sevawell_session", ""))
            store.note_access(user["id"], "second step turned on", address=address_of(request))
            return {"codes": [f"{c[:5]}-{c[5:]}" for c in codes]}

        @router.post(f"{PATH}/off")
        def turn_off(body: Code, request: Request) -> dict:
            user = me(request)
            if not self._accept(user["id"], body.code):
                raise HTTPException(403, "That code isn’t right. Wait for a new one in your app, then try again.")
            store.set_second_step(user["id"], None)
            store.note_access(user["id"], "second step turned off", address=address_of(request))
            return {"ok": True}

        return router
