"""Sevawell web demo: the landing page, the app, and the API behind it.

Nothing a person records, uploads or types is written to a database or a log.
Audio is held in an unnamed temporary file while it is sent on; notes live only
in the browser tab. There are no accounts yet, so this must not be used with
real patient information.
"""

import asyncio
import hmac
import json
import logging
import secrets
import tempfile
import time
from collections import deque
from pathlib import Path
from typing import AsyncIterator, Awaitable, Optional

import anthropic
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

from src.templates import CLINICAL_REVIEW_NOTICE, CLINICAL_TEMPLATES
from web.server import settings as config
from web.server.ask import ask
from web.server.claude import ClaudeError
from web.server.live import open_live
from web.server.notes import write_note
from web.server.review import check_note
from web.server.speech import SpeechError, transcribe

log = logging.getLogger("sevawell")
DIST = Path(__file__).resolve().parent.parent / "site" / "dist"
SAMPLES = json.loads((Path(__file__).parent / "samples.json").read_text("utf-8"))
COOKIE = "sevawell_demo"
COOKIE_SECONDS = 12 * 60 * 60
HEARTBEAT = 10

HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        "media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; "
        "frame-ancestors 'none'"
    ),
    "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}


class Passcode(BaseModel):
    passcode: str = Field(max_length=200)


class NoteRequest(BaseModel):
    template: str
    transcript: str = Field(min_length=1, max_length=400_000)
    own_notes: str = Field(default="", max_length=20_000)
    made_up: bool = False


class CheckRequest(BaseModel):
    note: str = Field(min_length=1, max_length=100_000)
    transcript: str = Field(min_length=1, max_length=400_000)
    own_notes: str = Field(default="", max_length=20_000)
    made_up: bool = False


class PastSession(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    text: str = Field(min_length=1, max_length=400_000)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2_000)
    sessions: list[PastSession] = Field(min_length=1, max_length=20)
    made_up: bool = False

    @model_validator(mode="after")
    def not_too_long(self) -> "AskRequest":
        # Every question sends all of these, so this is also its highest price.
        if sum(len(s.text) for s in self.sessions) > 600_000:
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

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    claude = anthropic.AsyncAnthropic(api_key=settings.anthropic_key) if settings.notes_live else None
    headers = dict(HEADERS)
    if settings.extra_live("live"):
        headers["Content-Security-Policy"] += f"; connect-src 'self' {settings.assemblyai_live_url}"
    signing_key = secrets.token_bytes(32)
    bad_tries: deque[float] = deque()
    jobs: set[asyncio.Task] = set()
    used = {"day": "", "count": 0}

    def sign(expires: str) -> str:
        return hmac.new(signing_key, expires.encode(), "sha256").hexdigest()

    def unlocked(request: Request) -> bool:
        expires, _, signature = request.cookies.get(COOKIE, "").partition(".")
        return (expires.isascii() and expires.isdigit() and signature.isascii()
                and hmac.compare_digest(signature, sign(expires)) and int(expires) > time.time())

    def spend(request: Request, live: bool, made_up: bool) -> None:
        """Every paid request passes through here."""
        if not live:
            raise HTTPException(503, "Live AI is not connected on this server yet.")
        if not unlocked(request):
            raise HTTPException(401, "Enter the demo passcode first.")
        if not made_up:
            raise HTTPException(400, "Confirm that this session is made up.")
        today = time.strftime("%Y-%m-%d", time.gmtime())
        if used["day"] != today:
            used.update(day=today, count=0)
        if used["count"] >= settings.daily_limit:
            raise HTTPException(429, "The demo has reached its limit for today.")
        used["count"] += 1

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
        if host == f"www.{site}":
            return f"https://{site}{path}"
        return None

    @app.middleware("http")
    async def route_and_add_headers(request: Request, call_next):
        target = moved(request)
        if target:
            response = RedirectResponse(target)
        else:
            if settings.site_domain and request.url.hostname == settings.app_domain and request.url.path == "/":
                request.scope["path"] = "/app/"
            response = await call_next(request)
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

    @app.post("/api/unlock")
    async def unlock(body: Passcode, request: Request, response: Response) -> dict:
        now = time.time()
        while bad_tries and bad_tries[0] < now - 60:
            bad_tries.popleft()
        if len(bad_tries) >= 10:
            raise HTTPException(429, "Too many tries. Wait a minute.")
        if not settings.passcode or not hmac.compare_digest(
                body.passcode.strip().encode(), settings.passcode.encode()):
            bad_tries.append(now)
            raise HTTPException(401, "That passcode is not right.")
        expires = str(int(now) + COOKIE_SECONDS)
        response.set_cookie(COOKIE, f"{expires}.{sign(expires)}", max_age=COOKIE_SECONDS,
                            httponly=True, samesite="strict", secure=request.url.scheme == "https")
        return {"unlocked": True}

    @app.post("/api/transcribe")
    async def transcribe_audio(request: Request, made_up: bool = False) -> StreamingResponse:
        spend(request, settings.speech_live, made_up)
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
            audio.seek(0)
        except BaseException:
            audio.close()
            raise

        async def run() -> list[dict]:
            with audio:
                return await transcribe(audio, settings)

        # Not tied to the connection: if the browser goes away, the job still
        # reaches the step that deletes the recording from AssemblyAI.
        task = asyncio.create_task(run())
        jobs.add(task)
        task.add_done_callback(jobs.discard)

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
        if body.template not in CLINICAL_TEMPLATES:
            raise HTTPException(400, "Unknown note format.")
        spend(request, settings.notes_live, body.made_up)

        async def events() -> AsyncIterator[bytes]:
            written: list[str] = []
            yield _line(type="working")
            try:
                async for text in write_note(claude, settings.claude_model, body.template, body.transcript, body.own_notes):
                    written.append(text)
                    yield _line(type="text", text=text)
            except ClaudeError as error:
                yield _line(type="error", message=str(error))
                return
            content = "".join(written)
            if not content.strip():
                yield _line(type="error", message="The AI returned an empty note. Try again.")
                return
            # The page shows the review notice itself, from /api/status.
            yield _line(type="done", content=content.strip())

        return _stream(events())

    def answer(name: str, work: Awaitable[list[dict]]) -> StreamingResponse:
        """Keeps the connection open while Claude works, then sends the whole result."""
        async def events() -> AsyncIterator[bytes]:
            task = asyncio.ensure_future(work)
            try:
                while not task.done():
                    yield _line(type="working")
                    await asyncio.wait({task}, timeout=HEARTBEAT)
                yield _line(type="done", **{name: task.result()})
            except ClaudeError as error:
                yield _line(type="error", message=str(error))
            except Exception as error:
                log.error("%s failed: %s", name, type(error).__name__)
                yield _line(type="error", message="The AI could not finish this. Try again.")
            finally:
                # Nobody is waiting any more, so stop paying for it.
                task.cancel()

        return _stream(events())

    @app.post("/api/check")
    async def check(body: CheckRequest, request: Request) -> StreamingResponse:
        spend(request, settings.extra_live("check"), body.made_up)
        return answer("findings", check_note(claude, settings.claude_model, body.note, body.transcript, body.own_notes))

    @app.post("/api/ask")
    async def ask_sessions(body: AskRequest, request: Request) -> StreamingResponse:
        spend(request, settings.extra_live("ask"), body.made_up)
        sessions = [s.model_dump() for s in body.sessions]
        return answer("answer", ask(claude, settings.claude_model, sessions, body.question))

    @app.post("/api/live")
    async def live(body: LiveRequest, request: Request) -> dict:
        spend(request, settings.extra_live("live"), body.made_up)
        try:
            return await open_live(settings)
        except SpeechError as error:
            raise HTTPException(502, str(error)) from error

    @app.get("/healthz")
    async def health() -> dict:
        return {"ok": True, "version": settings.version}

    @app.exception_handler(404)
    async def missing(request: Request, _error) -> Response:
        page = dist / "404.html"
        if request.url.path.startswith("/api/") or not page.is_file():
            return JSONResponse({"detail": "Not found"}, 404)
        return FileResponse(page, 404)

    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True))
    return app
