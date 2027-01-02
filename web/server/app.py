"""Sevawell on the web: the landing page, the app, and the API behind it.

Nothing a person records or types is ever logged. Audio is held in an unnamed
temporary file while it is sent on, and is never saved. The notes of people with
an account are saved encrypted (store.py). The studio and the demo save nothing.
Sevawell must not be used with real patient information yet (web/PLAN.md).
"""

import asyncio
import hmac
import json
import logging
import re
import secrets
import tempfile
import time
from collections import deque
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import unquote, urlsplit
from typing import AsyncIterator, Awaitable, BinaryIO, Literal, Optional

import anthropic
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

from src.templates import CLINICAL_REVIEW_NOTICE, CLINICAL_TEMPLATES, MAX_PROMPT_LEN
from web.server import settings as config
from web.server.accounts import accounts, signed_in
from web.server.ask import ask
from web.server.backup import Backups, hold
from web.server.calendar import Calendars, calendars
from web.server.claude import ClaudeError
from web.server.codes import Sender, codes
from web.server.documents import DocumentError, read_document
from web.server.followup import write_followup
from web.server.limits import BodyLimit
from web.server.live import open_live
from web.server.notes import write_note
from web.server.overview import TITLE, write_overview
from web.server.review import check_note
from web.server.scheduling import scheduling
from web.server.second import SecondStep
from web.server.speech import SpeechError, transcribe
from web.server.store import Store
from web.server.watch import Watch

log = logging.getLogger("sevawell")
DIST = Path(__file__).resolve().parent.parent / "site" / "dist"
SAMPLES = json.loads((Path(__file__).parent / "samples.json").read_text("utf-8"))
COOKIE = "sevawell_demo"
UPLOAD_SECONDS = 5 * 60  # without a new part
UPLOAD_MOST_SECONDS = 20 * 60
MAX_WAITING = 600 * 1024 * 1024  # all recordings together: they wait in memory
COOKIE_SECONDS = 12 * 60 * 60
HEARTBEAT = 10

HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        "media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; "
        "frame-ancestors 'none'"
    ),
    "Permissions-Policy": "microphone=(self), display-capture=(self), camera=(), geolocation=()",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}


class Passcode(BaseModel):
    passcode: str = Field(max_length=200)


class NoteRequest(BaseModel):
    template: str = ""
    # A format the person wrote or changed. Only for people with an account.
    prompt: str = Field(default="", max_length=MAX_PROMPT_LEN)
    transcript: str = Field(min_length=1, max_length=400_000)
    own_notes: str = Field(default="", max_length=20_000)
    made_up: bool = False


class CheckRequest(BaseModel):
    note: str = Field(min_length=1, max_length=100_000)
    transcript: str = Field(min_length=1, max_length=400_000)
    own_notes: str = Field(default="", max_length=20_000)
    made_up: bool = False


class OverviewRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=400_000)
    own_notes: str = Field(default="", max_length=20_000)


class PastSession(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    text: str = Field(min_length=1, max_length=400_000)


class EarlierMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=20_000)


class Attached(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=400_000)
    cut: bool = False


class FollowUpRequest(BaseModel):
    note: str = Field(min_length=1, max_length=200_000)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2_000)
    history: list[EarlierMessage] = Field(default=[], max_length=20)
    sessions: list[PastSession] = Field(default=[], max_length=20)
    attached: list[Attached] = Field(default=[], max_length=5)
    made_up: bool = False

    @model_validator(mode="after")
    def not_too_long(self) -> "AskRequest":
        # Every question sends all of these, so this is also its highest price.
        if not self.sessions and not self.attached:
            raise ValueError("There is nothing to look through.")
        if sum(len(s.text) for s in [*self.sessions, *self.attached]) > 600_000:
            raise ValueError("Choose fewer sessions.")
        return self


class LiveRequest(BaseModel):
    made_up: bool = False


def _line(**event) -> bytes:
    return (json.dumps(event, ensure_ascii=False) + "\n").encode()


def _stream(events: AsyncIterator[bytes]) -> StreamingResponse:
    return StreamingResponse(events, media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


def create_app(settings: Optional[config.Settings] = None, dist: Path = DIST) -> FastAPI:
    settings = settings or config.from_env()
    if (settings.anthropic_key or settings.assemblyai_key) and not settings.passcode:
        log.warning("AI keys are set but SEVAWELL_PASSCODE is not, so live AI stays off")

    # With a key but no usable file this stops the server: notes that seem to save must be saved.
    store = Store(settings.data_dir, settings.data_key, settings.new_accounts_daily) if settings.accounts_on else None
    running = hold(settings.data_dir) if store else None
    backups = Backups(settings, store) if store else None
    watch = Watch(settings, store, backups)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        watch.start()
        yield
        watch.stop()
        if running:
            running.close()

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.watch = watch
    app.state.store = store
    claude = anthropic.AsyncAnthropic(api_key=settings.anthropic_key) if settings.notes_live else None
    headers = dict(HEADERS)
    if settings.extra_live("live") or (store and settings.speech_live):
        headers["Content-Security-Policy"] += f"; connect-src 'self' {settings.assemblyai_live_url}"
    signing_key = secrets.token_bytes(32)
    bad_tries: deque[float] = deque()
    jobs: set[asyncio.Task] = set()
    used: dict = {"day": ""}
    uploads: dict[tuple[str, str], dict] = {}
    sending: dict[asyncio.Task, int] = {}
    writing: set[object] = set()  # answers from Claude that somebody is waiting for

    def sign(expires: str) -> str:
        return hmac.new(signing_key, expires.encode(), "sha256").hexdigest()

    def unlocked(request: Request) -> bool:
        expires, _, signature = request.cookies.get(COOKIE, "").partition(".")
        return (expires.isascii() and expires.isdigit() and signature.isascii()
                and hmac.compare_digest(signature, sign(expires)) and int(expires) > time.time())

    sender = Sender(settings, store)
    held = Calendars(settings, store)
    second = SecondStep(store)
    reading, readers = asyncio.Semaphore(1), set()  # documents: one at a time, and one for each person

    def code_matches(code: str) -> bool:
        return bool(settings.passcode) and hmac.compare_digest(code.strip().encode(), settings.passcode.encode())

    async def spend(user: Optional[dict], request: Request, live: bool, made_up: bool, speech: bool = False) -> None:
        """Every paid request passes through here."""
        if not live:
            raise HTTPException(503, "The AI isn’t connected on this server yet.")
        if user:
            # By email and not by account, so deleting the account does not start the day again.
            limits = {f"ai {user['email']}": settings.account_daily_limit, "ai": settings.total_daily_limit}
            if speech:
                limits |= {f"speech {user['email']}": settings.speech_daily_limit, "speech": settings.total_speech_daily_limit}
            full = await asyncio.to_thread(store.take, limits)
            if full:
                raise HTTPException(429, ("Sevawell has" if full in ("ai", "speech") else "You’ve")
                                    + " reached today’s limit. It starts again at midnight UTC.")
            return
        if not unlocked(request):
            raise HTTPException(401, "Enter the passcode first.")
        if not made_up:
            raise HTTPException(400, "Confirm that this session is made up.")
        today = time.strftime("%Y-%m-%d", time.gmtime())
        if used["day"] != today:
            used.clear()
            used["day"] = today
        if used.get("demo", 0) >= settings.daily_limit:
            raise HTTPException(429, "The demo has reached its limit for today.")
        used["demo"] = used.get("demo", 0) + 1

    async def person(request: Request) -> Optional[dict]:
        return await asyncio.to_thread(signed_in, request, store)

    def moved(request: Request) -> Optional[str]:
        """Where a page lives, if it is not at the address that was asked for."""
        host, path = request.url.hostname, request.url.path
        site, app_host = settings.site_domain, settings.app_domain
        in_app = path == "/app" or path.startswith("/app/")
        if not site or not app_host:
            return None
        if host == app_host and in_app:
            return "/"
        if host in (site, f"www.{site}") and in_app:
            return f"https://{app_host}/"
        if path == "/demo" or (path == "/demo/" and host in (site, f"www.{site}")):
            return f"https://{app_host}/demo/" if host in (site, f"www.{site}") else "/demo/"
        if host == f"www.{site}":
            return f"https://{site}{path}"
        return None

    @app.middleware("http")
    async def route_and_add_headers(request: Request, call_next):
        target = moved(request)
        origin = request.headers.get("origin")
        if (request.method not in ("GET", "HEAD", "OPTIONS") and origin
                and urlsplit(origin).netloc != request.headers.get("host")):
            # Another website is trying to act for somebody who is signed in here.
            response = JSONResponse({"detail": "This request came from another website."}, 403)
        elif target:
            response = RedirectResponse(target)
        else:
            if settings.site_domain and request.url.hostname == settings.app_domain and request.url.path == "/":
                request.scope["path"] = "/app/"
            elif request.url.path == "/demo/":
                # The same page. app/web/start.js sees the address and opens the sample clinic.
                request.scope["path"] = "/app/"
            elif re.fullmatch(r"/book/[^/]+/?|/visit/?", request.url.path):
                # One page, for choosing a time and for changing it later. It reads its own address.
                request.scope["path"] = "/book/"
            response = await call_next(request)
            if request.url.path.startswith(("/book/", "/visit")):
                response.headers["X-Robots-Tag"] = "noindex"
        for name, value in headers.items():
            response.headers.setdefault(name, value)
        if request.url.scheme == "https":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/status")
    async def status(request: Request) -> dict:
        return {
            "notes": settings.notes_live,
            "speech": settings.speech_live,
            "extras": {name: settings.extra_live(name) for name in config.EXTRAS},
            "unlocked": unlocked(request),
            "notice": CLINICAL_REVIEW_NOTICE.strip("*"),
            "templates": [{"id": t["id"], "name": t["name"]} for t in CLINICAL_TEMPLATES.values()],
            "samples": SAMPLES,
        }

    @app.get("/api/me")
    async def me(request: Request) -> dict:
        """What the app needs before it can start."""
        user = await person(request)
        owner = bool(user) and await asyncio.to_thread(store.is_owner, user["id"])
        return {
            "accounts": bool(store),
            "codes": sender.on(),
            # Whoever set the server up can turn sign-in codes on from their account page.
            "owner": owner and not sender.fixed,
            # And connect Zernio there, so that people can see their calendar.
            "calendar": {"on": held.on(), "owner": owner},
            "runs": owner,
            "user": user and {"id": user["id"], "name": user["name"], "email": user["email"]},
            "notes": settings.notes_live,
            "speech": settings.speech_live,
        }

    @app.get("/api/templates")
    async def templates() -> dict:
        return {"templates": list(CLINICAL_TEMPLATES.values()), "notice": CLINICAL_REVIEW_NOTICE}

    app.include_router(accounts(store, code_matches, second.sign_in, sender.on, held.forget))
    app.include_router(codes(sender, store, code_matches, second.sign_in))
    app.include_router(second.routes())
    app.include_router(calendars(held, settings, store, code_matches))
    app.include_router(scheduling(held, settings, store))

    @app.post("/api/unlock")
    async def unlock(body: Passcode, request: Request, response: Response) -> dict:
        now = time.time()
        while bad_tries and bad_tries[0] < now - 60:
            bad_tries.popleft()
        if len(bad_tries) >= 10:
            raise HTTPException(429, "Too many tries. Wait a minute.")
        if not code_matches(body.passcode):
            bad_tries.append(now)
            raise HTTPException(401, "That passcode is not right.")
        expires = str(int(now) + COOKIE_SECONDS)
        response.set_cookie(COOKIE, f"{expires}.{sign(expires)}", max_age=COOKIE_SECONDS,
                            httponly=True, samesite="strict", secure=request.url.scheme == "https")
        return {"unlocked": True}

    def drop_uploads(keep) -> None:
        for key in [key for key, upload in uploads.items() if not keep(key, upload)]:
            uploads.pop(key)["file"].close()

    @app.put("/api/audio/{upload}/{part}")
    async def receive_audio(upload: str, part: int, request: Request) -> dict:
        """A long recording arrives in parts: Traefik cuts off any request that takes over a minute."""
        user = await person(request)
        if not user:
            raise HTTPException(401, "Please sign in.")
        if not settings.speech_live:
            raise HTTPException(503, "The AI isn’t connected on this server yet.")
        data = await request.body()  # limits.py has checked its size
        if not data:
            raise HTTPException(400, "This part of the recording is empty.")
        if part == 0 and await asyncio.to_thread(store.take, {f"recordings {user['email']}": settings.account_daily_limit}):
            raise HTTPException(429, "You’ve reached today’s limit. It starts again at midnight UTC.")
        # No waiting from here on, so two requests cannot mix up one recording.
        now, key = time.time(), (user["id"], upload)
        drop_uploads(lambda _key, u: u["at"] > now - UPLOAD_SECONDS and u["begun"] > now - UPLOAD_MOST_SECONDS)
        if part == 0:
            drop_uploads(lambda k, _u: k != key)
            if sum(k[0] == user["id"] for k in uploads) >= 2:
                raise HTTPException(429, "Other recordings are still being sent. Try again in a moment.")
            uploads[key] = {"file": tempfile.TemporaryFile(), "parts": 0, "size": 0, "at": now, "begun": now}
        found = uploads.get(key)
        if found and part == found["parts"] - 1:
            return {"ok": True}  # Sent twice, because the first answer got lost.
        if not found or part != found["parts"]:
            raise HTTPException(409, "The recording has to be sent again from the start.")
        if sum(u["size"] for k, u in uploads.items() if k[0] == user["id"]) + len(data) > settings.max_audio_bytes:
            drop_uploads(lambda k, _u: k != key)
            raise HTTPException(413, "This recording is too large. The limit is 200 MB.")
        if sum(u["size"] for u in uploads.values()) + sum(sending.values()) + len(data) > MAX_WAITING:
            drop_uploads(lambda k, _u: k != key)
            raise HTTPException(429, "Sevawell is busy right now. Try again in a few minutes.")
        found["file"].write(data)
        found.update(parts=part + 1, size=found["size"] + len(data), at=now)
        return {"ok": True}

    async def whole_body(request: Request) -> BinaryIO:
        audio = tempfile.TemporaryFile()
        try:
            size = 0
            async for chunk in request.stream():
                size += len(chunk)
                if size > settings.max_audio_bytes:
                    raise HTTPException(413, "This recording is too large. The limit is 200 MB.")
                await asyncio.to_thread(audio.write, chunk)
            if not size:
                raise HTTPException(400, "The recording is empty.")
            return audio
        except BaseException:
            audio.close()
            raise

    @app.post("/api/transcribe")
    async def transcribe_audio(request: Request, made_up: bool = False, upload: str = "") -> StreamingResponse:
        user = await person(request)
        if user:
            key = (user["id"], upload)
            held = uploads.pop(key, None)  # Before any waiting, so a second request cannot take it too.
            if not held:
                raise HTTPException(409, "The recording has to be sent again from the start.")
            try:
                await spend(user, request, settings.speech_live, made_up, speech=True)
            except BaseException:
                held["file"].close()  # The browser still has the recording, and sends it again.
                raise
            audio = held["file"]
        else:
            await spend(user, request, settings.speech_live, made_up)
            audio = await whole_body(request)
        size = audio.seek(0, 2)
        audio.seek(0)

        async def run() -> list[dict]:
            with audio:
                try:
                    turns = await transcribe(audio, settings, watch.left_over)
                except SpeechError as error:
                    if error.service:
                        watch.failed("speech")
                    raise
                watch.worked("speech")
                return turns

        # Not tied to the connection: if the browser goes away, the job still
        # reaches the step that deletes the recording from AssemblyAI.
        task = asyncio.create_task(run())
        jobs.add(task)
        task.add_done_callback(jobs.discard)
        sending[task] = size
        task.add_done_callback(sending.pop)

        async def events() -> AsyncIterator[bytes]:
            while not task.done():
                yield _line(type="working")
                await asyncio.wait({task}, timeout=HEARTBEAT)
            try:
                yield _line(type="done", turns=task.result())
            except SpeechError as error:
                yield _line(type="error", message=str(error))
            except Exception as error:
                log.error("Transcription failed: %s", type(error).__name__)
                yield _line(type="error", message="The recording could not be transcribed. Try again.")

        return _stream(events())

    @app.post("/api/note")
    async def note(body: NoteRequest, request: Request) -> StreamingResponse:
        user = await person(request)
        prompt = body.prompt.strip() if user else ""
        if not prompt:
            if body.template not in CLINICAL_TEMPLATES:
                raise HTTPException(400, "Unknown note format.")
            prompt = CLINICAL_TEMPLATES[body.template]["prompt"]
        await spend(user, request, settings.notes_live, body.made_up)

        async def events() -> AsyncIterator[bytes]:
            written: list[str] = []
            at_work = object()
            writing.add(at_work)
            try:
                yield _line(type="working")
                async for text in write_note(claude, settings.claude_model, prompt, body.transcript, body.own_notes):
                    written.append(text)
                    yield _line(type="text", text=text)
                watch.worked("notes")
            except ClaudeError as error:
                if error.service:
                    watch.failed("notes")
                yield _line(type="error", message=str(error))
                return
            finally:
                writing.discard(at_work)
            content = "".join(written)
            if not content.strip():
                yield _line(type="error", message="The AI returned an empty note. Try again.")
                return
            # The page shows the review notice itself, from /api/status.
            yield _line(type="done", content=content.strip())

        return _stream(events())

    def answer(name: str, work: Awaitable) -> StreamingResponse:
        """Keeps the connection open while Claude works, then sends the whole result."""
        async def events() -> AsyncIterator[bytes]:
            task = asyncio.ensure_future(work)
            writing.add(task)
            try:
                while not task.done():
                    yield _line(type="working")
                    await asyncio.wait({task}, timeout=HEARTBEAT)
                result = task.result()
                watch.worked("notes")
                yield _line(type="done", **{name: result})
            except ClaudeError as error:
                if error.service:
                    watch.failed("notes")
                yield _line(type="error", message=str(error))
            except Exception as error:
                log.error("%s failed: %s", name, type(error).__name__)
                yield _line(type="error", message="The AI could not finish this. Try again.")
            finally:
                writing.discard(task)
                # Nobody is waiting any more, so stop paying for it.
                task.cancel()

        return _stream(events())

    @app.post("/api/check")
    async def check(body: CheckRequest, request: Request) -> StreamingResponse:
        user = await person(request)
        await spend(user, request, settings.notes_live if user else settings.extra_live("check"), body.made_up)
        return answer("findings", check_note(claude, settings.claude_model, body.note, body.transcript, body.own_notes))

    @app.post("/api/ask")
    async def ask_sessions(body: AskRequest, request: Request) -> StreamingResponse:
        user = await person(request)
        await spend(user, request, settings.notes_live if user else settings.extra_live("ask"), body.made_up)
        sessions = [s.model_dump() for s in body.sessions]
        history = [m.model_dump() for m in body.history]
        attached = [d.model_dump() for d in body.attached]
        return answer("answer", ask(claude, settings.claude_model, sessions, body.question, history, attached))

    @app.post("/api/overview")
    async def overview(body: OverviewRequest, request: Request) -> StreamingResponse:
        user = await person(request)
        if not user:
            raise HTTPException(401, "Please sign in.")
        await spend(user, request, settings.notes_live, False)
        return answer("overview", write_overview(claude, settings.claude_model, body.transcript, body.own_notes))

    @app.post("/api/title")
    async def title(body: OverviewRequest, request: Request) -> StreamingResponse:
        user = await person(request)
        if not user:
            raise HTTPException(401, "Please sign in.")
        await spend(user, request, settings.notes_live, False)
        return answer("title", write_overview(claude, settings.claude_model, body.transcript, body.own_notes, TITLE))

    @app.post("/api/followup")
    async def followup(body: FollowUpRequest, request: Request) -> StreamingResponse:
        user = await person(request)
        if not user:
            raise HTTPException(401, "Please sign in.")
        await spend(user, request, settings.notes_live, False)
        return answer("email", write_followup(claude, settings.claude_model, body.note))

    @app.post("/api/document")
    async def document(request: Request) -> dict:
        """Only reads the file. The page saves its text, encrypted, with the chat it belongs to."""
        user = await person(request)
        if not user:
            raise HTTPException(401, "Please sign in.")
        # In a header, because addresses end up in the logs of whatever stands in front of this server.
        name = unquote(request.headers.get("x-sevawell-file", ""))[:255]
        if user["id"] in readers:
            raise HTTPException(429, "Your last document is still being read. Try again in a moment.")
        readers.add(user["id"])
        try:
            if await asyncio.to_thread(store.take, {f"documents {user['email']}": 100}):
                raise HTTPException(429, "You’ve reached today’s limit. It starts again at midnight UTC.")
            data = await request.body()
            # Waits here and not in a thread, because every other request needs those threads.
            await asyncio.wait_for(reading.acquire(), 15)
            try:
                return await asyncio.to_thread(read_document, name, data)
            finally:
                reading.release()
        except TimeoutError as error:
            raise HTTPException(503, "Sevawell is busy with another document. Try again in a moment.") from error
        except DocumentError as error:
            raise HTTPException(422, str(error)) from error
        finally:
            readers.discard(user["id"])

    @app.post("/api/live")
    async def live(body: LiveRequest, request: Request) -> dict:
        user = await person(request)
        await spend(user, request, settings.speech_live if user else settings.extra_live("live"), body.made_up, speech=True)
        try:
            return await open_live(settings)
        except SpeechError as error:
            if error.service:
                watch.failed("speech")
            raise HTTPException(502, str(error)) from error

    app.add_middleware(BodyLimit)

    @app.get("/healthz")
    async def health() -> Response:
        """Whether this version works. The updater goes back to the old one if it does not."""
        works = await asyncio.to_thread(watch.database_works)
        return JSONResponse({"ok": works, "version": settings.version}, 200 if works else 503)

    @app.get("/statusz")
    async def problems() -> Response:
        """Whether somebody should look at the server. For an uptime service, so it holds codes and nothing else."""
        found = await asyncio.to_thread(watch.problems)
        return JSONResponse({"ok": not found, "problems": found}, 503 if found else 200, {"Cache-Control": "no-store"})

    @app.get("/busyz")
    async def busy(request: Request) -> dict:
        """What a restart would cut off. Only the updater asks, from inside the container."""
        if not request.client or request.client.host != "127.0.0.1":
            raise HTTPException(404, "Not found")
        fresh = time.time() - UPLOAD_SECONDS
        return {"busy": len(jobs) + len(writing) + sum(u["at"] > fresh for u in uploads.values())}

    @app.get("/api/owner/health")
    async def owner_health(request: Request) -> dict:
        user = await person(request)
        if not user or not await asyncio.to_thread(store.is_owner, user["id"]):
            raise HTTPException(403, "Only the person who set Sevawell up can see this.")
        state = await asyncio.to_thread(backups.state)
        return {"problems": await asyncio.to_thread(watch.problems), "alerts": bool(settings.alert_url), "version": settings.version,
                "backups": {"on": backups.on, "made": state.get("made"), "checked": state.get("checked")}}

    @app.exception_handler(404)
    async def missing(request: Request, error) -> Response:
        page = dist / "404.html"
        if request.url.path.startswith("/api/") or not page.is_file():
            return JSONResponse({"detail": error.detail}, 404)
        return FileResponse(page, 404)

    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True))
    return app
