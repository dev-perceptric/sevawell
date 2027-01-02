"""Signing in, and each person's own saved notes."""

import asyncio
import json
import threading
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from web.server.signing import Addendum, Locked, Signature, add, sign
from web.server.store import SESSION_SECONDS, Conflict, Store, clean_email

COOKIE = "sevawell_session"
# A small body can grow twenty times as it is read, so only two are read at once.
_reading = threading.BoundedSemaphore(2)
_WINDOW = 15 * 60
EMAIL = r"^\s*[^@\s,;<>\"]+@[^@\s,;<>\"]+\.[^@\s,;<>\"]+\s*$"


class NewAccount(BaseModel):
    code: str = Field(max_length=200)
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(max_length=254, pattern=EMAIL)
    password: str = Field(min_length=12, max_length=200)
    # Sevawell is not ready for real patients yet (web/PLAN.md), and each person says they know.
    accepted: bool


class SignIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class NewPassword(BaseModel):
    current: str = Field(max_length=200)
    password: str = Field(min_length=12, max_length=200)


class ConfirmDelete(BaseModel):
    password: str = Field(default="", max_length=200)
    # Somebody who signs in with a code has no password, so they type their email.
    email: str = Field(default="", max_length=254)


class Record(BaseModel):
    version: int = Field(ge=0)
    body: dict


class Tries:
    """Slows down guessing. Kept in memory, so a restart forgets it."""

    def __init__(self) -> None:
        self._failed: dict[str, deque[float]] = defaultdict(deque)

    def _recent(self, name: str) -> int:
        failed = self._failed.get(name)
        while failed and failed[0] < time.time() - _WINDOW:
            failed.popleft()
        if not failed:
            self._failed.pop(name, None)
            return 0
        return len(failed)

    def check(self, **limits: tuple[str, int]) -> None:
        if any(self._recent(f"{kind}:{value}") >= most for kind, (value, most) in limits.items()):
            raise HTTPException(429, "Too many tries. Wait 15 minutes, then try again.")

    def failed(self, **limits: tuple[str, int]) -> None:
        if len(self._failed) > 10_000:
            self._failed.clear()
        for kind, (value, _most) in limits.items():
            self._failed[f"{kind}:{value}"].append(time.time())


def address_of(request: Request) -> str:
    return request.client.host if request.client else ""


def signed_in(request: Request, store: Optional[Store]) -> Optional[dict]:
    """Who is asking. A page also says whose it is, because somebody else may have signed in from
    another tab since it opened, and its next recording must not land in their account."""
    user = store.session_user(request.cookies.get(COOKIE, "")) if store else None
    if user and request.headers.get("x-sevawell-user", user["id"]) != user["id"]:
        raise HTTPException(401, "Somebody else has signed in on this device. Please sign in again.")
    return user


def start_session(store: Store, user: str, request: Request, response: Response) -> None:
    response.set_cookie(COOKIE, store.start_session(user), max_age=SESSION_SECONDS,
                        httponly=True, samesite="strict", secure=request.url.scheme == "https")


def accounts(store: Optional[Store], code_matches, finish_sign_in, codes_on=lambda: False, before_delete=lambda _user: None) -> APIRouter:
    router = APIRouter()
    tries = Tries()

    def ready() -> Store:
        if not store:
            raise HTTPException(503, "Accounts are not set up on this server yet.")
        return store

    def passwords() -> None:
        # Anybody with an invite code could make a password account with somebody else's email. With codes, that door is shut.
        if codes_on():
            raise HTTPException(403, "Sign in with a code from your email.")

    def me(request: Request, open_store: Store = Depends(ready)) -> dict:
        user = signed_in(request, open_store)
        if not user:
            raise HTTPException(401, "Please sign in.")
        return user

    def start(user: str, request: Request, response: Response) -> None:
        start_session(store, user, request, response)

    # Plain `def`, so checking a password or opening notes never holds up other requests.

    @router.post("/api/account", dependencies=[Depends(passwords)])
    def create(body: NewAccount, request: Request, response: Response, open_store: Store = Depends(ready)) -> dict:
        limits = {"code": (address_of(request), 10)}
        tries.check(**limits)
        if not code_matches(body.code):
            tries.failed(**limits)
            raise HTTPException(401, "That invite code isn’t right.")
        if not body.accepted:
            raise HTTPException(400, "Please confirm that you won’t use Sevawell for patient visits yet.")
        user = open_store.create_user(body.email, body.name, body.password)
        if not user:
            raise HTTPException(409, "There’s already an account with that email. Try signing in.")
        open_store.note_access(user, "account created", address=address_of(request))
        start(user, request, response)
        return {"ok": True}

    @router.post("/api/session", dependencies=[Depends(passwords)])
    def sign_in(body: SignIn, request: Request, response: Response, open_store: Store = Depends(ready)) -> dict:
        email, address = body.email.strip().lower(), address_of(request)
        limits = {"pair": (f"{email} {address}", 10), "address": (address, 30), "email": (email, 50)}
        tries.check(**limits)
        user = open_store.find_user(email, body.password)
        if not user:
            tries.failed(**limits)
            raise HTTPException(401, "That email or password isn’t right.")
        return finish_sign_in(user, request, response)

    @router.delete("/api/session")
    def sign_out(request: Request, response: Response, open_store: Store = Depends(ready)) -> dict:
        user = signed_in(request, open_store)
        if user:
            open_store.end_session(request.cookies[COOKIE])
            open_store.note_access(user["id"], "signed out", address=address_of(request))
        response.delete_cookie(COOKIE)
        return {"ok": True}

    def confirm(user: dict, password: str, open_store: Store) -> None:
        limits = {"confirm": (user["id"], 10)}
        tries.check(**limits)
        if not open_store.check_password(user["id"], password):
            tries.failed(**limits)
            # 403 and not 401: this person is still signed in.
            raise HTTPException(403, "That password isn’t right.")

    @router.post("/api/account/password", dependencies=[Depends(passwords)])
    def change_password(body: NewPassword, request: Request, response: Response,
                        user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        confirm(user, body.current, open_store)
        open_store.set_password(user["id"], body.password)
        open_store.note_access(user["id"], "password changed", address=address_of(request))
        start(user["id"], request, response)
        return {"ok": True}

    @router.post("/api/account/delete")
    def delete_account(body: ConfirmDelete, response: Response,
                       user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        if codes_on():
            if clean_email(body.email) != user["email"]:
                raise HTTPException(403, "That isn’t the email of this account.")
        else:
            confirm(user, body.password, open_store)
        before_delete(user["id"])
        open_store.delete_user(user["id"])
        response.delete_cookie(COOKIE)
        return {"ok": True}

    @router.get("/api/account/access")
    def access(user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        return {"access": open_store.recent_access(user["id"])}

    def valid(kind: str, record: str) -> None:
        if not Store.valid(kind, record):
            raise HTTPException(404, "Not found")

    def log(request: Request, user: dict, action: str, kind: str, record: str = "") -> None:
        # Settings and folders are not anybody's health information.
        if kind == "note":
            store.note_access(user["id"], action, record, address_of(request))

    @router.get("/api/records/{kind}")
    def list_records(kind: str, request: Request, full: bool = False,
                     user: dict = Depends(me), open_store: Store = Depends(ready)) -> StreamingResponse:
        valid(kind, "x")
        if full:
            log(request, user, "all notes read", kind)

        def pieces():
            yield '{"records": ['
            for index, found in enumerate(open_store.list_records(user["id"], kind, full)):
                yield (", " if index else "") + json.dumps(found, ensure_ascii=False)
            yield "]}"

        return StreamingResponse(pieces(), media_type="application/json")

    @router.get("/api/records/{kind}/{record}")
    def read(kind: str, record: str, request: Request,
             user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        valid(kind, record)
        found = open_store.read_record(user["id"], kind, record)
        if not found:
            raise HTTPException(404, "Not found")
        log(request, user, "note read", kind, record)
        return found

    async def record_of(request: Request) -> Record:
        raw = await request.body()  # limits.py has checked its size

        def parse() -> Record:
            with _reading:
                return Record.model_validate(json.loads(raw))

        try:
            return await asyncio.to_thread(parse)
        except ValueError as error:
            raise HTTPException(422, "This could not be saved.") from error

    @router.put("/api/records/{kind}/{record}")
    def write(kind: str, record: str, request: Request, user: dict = Depends(me),
              body: Record = Depends(record_of), open_store: Store = Depends(ready)) -> dict:
        valid(kind, record)
        try:
            version = open_store.write_record(user["id"], kind, record, body.version, body.body)
        except Conflict as error:
            raise HTTPException(409, "This was changed in another window.") from error
        except Locked as error:
            raise HTTPException(423, str(error)) from error
        except ValueError as error:
            raise HTTPException(413, str(error)) from error
        log(request, user, "note saved", kind, record)
        return {"version": version}

    @router.delete("/api/records/{kind}/{record}")
    def delete(kind: str, record: str, request: Request,
               user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        valid(kind, record)
        try:
            gone = open_store.delete_record(user["id"], kind, record)
        except Locked as error:
            raise HTTPException(423, str(error)) from error
        if gone:
            log(request, user, "note deleted", kind, record)
        return {"ok": True}

    def change_signed(record: str, request: Request, user: dict, open_store: Store, action: str, edit) -> dict:
        valid("note", record)
        try:
            found = open_store.change_signed(user["id"], record, edit)
        except Locked as error:
            raise HTTPException(423, str(error)) from error
        except ValueError as error:
            raise HTTPException(413, str(error)) from error
        log(request, user, action, "note", record)
        return found

    @router.post("/api/sign/{record}")
    def sign_note(record: str, body: Signature, request: Request,
                  user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        return change_signed(record, request, user, open_store, "note signed", lambda note: sign(note, body, user["email"]))

    @router.post("/api/addendum/{record}")
    def add_to_note(record: str, body: Addendum, request: Request,
                    user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        return change_signed(record, request, user, open_store, "addendum added", lambda note: add(note, body, user["email"]))

    @router.get("/api/recording-key")
    def recording_key(user: dict = Depends(me), open_store: Store = Depends(ready)) -> dict:
        return {"key": open_store.recording_key(user["id"])}

    return router


