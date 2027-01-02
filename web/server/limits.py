"""Reads request bodies with a limit, before anything else holds them in memory."""

import asyncio
from collections import Counter

from fastapi.responses import JSONResponse

MAX_SMALL = 32_000
MAX_JSON = 3_000_000
LARGE = ("/api/records/", "/api/note", "/api/check", "/api/ask", "/api/overview", "/api/title", "/api/followup", "/api/sign/", "/api/addendum/")
MAX_DOCUMENT = 10 * 1024 * 1024
MAX_PART = 4 * 1024 * 1024
MAX_TOGETHER = 100_000_000
MAX_ADDRESS = 20_000_000  # from one address, so nobody can use up the rest alone
SECONDS = 60


class BodyLimit:
    def __init__(self, app) -> None:
        self.app = app
        self.held = 0
        self.by: Counter[str] = Counter()

    async def __call__(self, scope, receive, send) -> None:
        # A whole recording goes straight to a file, and has its own limit.
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS") or scope["path"] == "/api/transcribe":
            return await self.app(scope, receive, send)
        path, who = scope["path"], (scope.get("client") or ("",))[0]
        most = MAX_PART if path.startswith("/api/audio/") else MAX_DOCUMENT if path == "/api/document" else MAX_JSON if path.startswith(LARGE) else MAX_SMALL
        body, problem = bytearray(), None

        async def read() -> bool:
            nonlocal problem
            while True:
                message = await receive()
                if message["type"] != "http.request":
                    return False  # The browser went away.
                chunk = message.get("body", b"")
                body.extend(chunk)
                self.held += len(chunk)
                self.by[who] += len(chunk)
                if len(body) > most:
                    problem = JSONResponse({"detail": "This is too large to send."}, 413)
                elif self.held > MAX_TOGETHER or self.by[who] > MAX_ADDRESS:
                    problem = JSONResponse({"detail": "Sevawell is busy right now. Try again in a moment."}, 503)
                if problem or not message.get("more_body"):
                    return True

        try:
            try:
                if not await asyncio.wait_for(read(), SECONDS):
                    return
            except asyncio.TimeoutError:
                problem = JSONResponse({"detail": "That took too long to send. Try again."}, 408)
            if problem:
                return await problem(scope, receive, send)
            given = False

            async def replay():
                nonlocal given
                if given:
                    return await receive()
                given = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            await self.app(scope, replay, send)
        finally:
            self.held -= len(body)
            self.by[who] -= len(body)
            if not self.by[who]:
                del self.by[who]
