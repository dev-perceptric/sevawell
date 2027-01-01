"""Stand-ins for AssemblyAI and Anthropic, so tests need no keys and cost nothing."""

import base64
import json
from urllib.parse import parse_qsl

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

NOTE = ("## Subjective\n\n- Practice on **four** nights.\n\n## Objective\n\n- /r/ in words: 16/20\n"
        "  - Model on the first few\n\n## Assessment\n\nNot documented\n\n## Plan\n\n1. Same cards")


class Upstream:
    def __init__(self) -> None:
        self.app = FastAPI()
        self.audio = b""
        self.job: dict = {}
        self.message: dict = {}
        self.deleted: list[str] = []
        self.polls = 0
        self.speech_result: dict = {"status": "completed", "utterances": [
            {"speaker": "A", "text": "How was practice?", "start": 400},
            {"speaker": "B", "text": "Four nights.", "start": 2100}]}
        self.stop_reason = "end_turn"
        self.note_status = 200
        self.blocks: list[dict] = [{"type": "text", "text": NOTE}]
        self.token: dict = {}
        self.speech_status = 200
        self.google: dict = {}  # what Google says about the person who signs in
        self.google_asked: dict = {}
        app = self.app

        @app.post("/v2/upload")
        async def upload(request: Request):
            self.audio = await request.body()
            return {"upload_url": "https://files.invalid/1"}

        @app.post("/v2/transcript")
        async def submit(request: Request):
            self.job = await request.json()
            self.polls = 0
            return {"id": "job1", "status": "queued"}

        @app.get("/v2/transcript/job1")
        async def poll():
            self.polls += 1
            return {"id": "job1", "status": "processing"} if self.polls < 2 else {"id": "job1", **self.speech_result}

        @app.delete("/v2/transcript/job1")
        async def delete():
            self.deleted.append("job1")
            return {"id": "job1", "status": "completed"}

        @app.get("/v2/transcript")
        async def recent():
            return JSONResponse({"transcripts": []}, self.speech_status)

        @app.post("/google/token")
        async def google_token(request: Request):
            self.google_asked = dict(parse_qsl((await request.body()).decode()))
            body = base64.urlsafe_b64encode(json.dumps(self.google).encode()).decode().rstrip("=")
            return {"id_token": f"x.{body}.x"}

        @app.post("/v1/token")
        async def token(request: Request):
            self.token = {"key": request.headers["authorization"], **await request.json()}
            if self.speech_status != 200:
                return JSONResponse({"detail": "Invalid API key"}, self.speech_status)
            return {"token": "short-lived", "expires_in_seconds": 60}

        @app.post("/v1/messages")
        async def messages(request: Request):
            self.message = await request.json()
            if self.note_status != 200:
                return JSONResponse({"type": "error", "error": {"type": "x", "message": "secret detail"}}, self.note_status)
            usage = {"input_tokens": 1, "output_tokens": 1}
            if not self.message.get("stream"):
                return {"id": "m", "type": "message", "role": "assistant", "model": self.message["model"],
                        "content": self.blocks, "stop_reason": "end_turn", "stop_sequence": None, "usage": usage}
            parts = []
            for index, block in enumerate(self.blocks):
                parts.append({"type": "content_block_start", "index": index, "content_block": {"type": "text", "text": ""}})
                parts += [{"type": "content_block_delta", "index": index, "delta": {"type": "citations_delta", "citation": c}}
                          for c in block.get("citations", [])]
                parts += [{"type": "content_block_delta", "index": index,
                           "delta": {"type": "text_delta", "text": block["text"][i:i + 20]}}
                          for i in range(0, len(block["text"]), 20)]
                parts.append({"type": "content_block_stop", "index": index})
            events = [
                {"type": "message_start", "message": {"id": "m", "type": "message", "role": "assistant", "content": [],
                 "model": self.message["model"], "stop_reason": None, "stop_sequence": None, "usage": usage}},
                *parts,
                {"type": "message_delta", "delta": {"stop_reason": self.stop_reason, "stop_sequence": None}, "usage": usage},
                {"type": "message_stop"},
            ]
            return StreamingResponse((f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events),
                                     media_type="text/event-stream")


app = Upstream().app
