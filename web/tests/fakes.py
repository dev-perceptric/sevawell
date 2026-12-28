"""Stand-ins for AssemblyAI and Anthropic, so tests need no keys and cost nothing."""

import json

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
            {"speaker": "A", "text": "How was practice?"}, {"speaker": "B", "text": "Four nights."}]}
        self.stop_reason = "end_turn"
        self.note_status = 200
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

        @app.post("/v1/messages")
        async def messages(request: Request):
            self.message = await request.json()
            if self.note_status != 200:
                return JSONResponse({"type": "error", "error": {"type": "x", "message": "secret detail"}}, self.note_status)
            usage = {"input_tokens": 1, "output_tokens": 1}
            events = [
                {"type": "message_start", "message": {"id": "m", "type": "message", "role": "assistant", "content": [],
                 "model": self.message["model"], "stop_reason": None, "stop_sequence": None, "usage": usage}},
                {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}},
                *({"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": NOTE[i:i + 20]}}
                  for i in range(0, len(NOTE), 20)),
                {"type": "content_block_stop", "index": 0},
                {"type": "message_delta", "delta": {"stop_reason": self.stop_reason, "stop_sequence": None}, "usage": usage},
                {"type": "message_stop"},
            ]
            return StreamingResponse((f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events),
                                     media_type="text/event-stream")


app = Upstream().app
