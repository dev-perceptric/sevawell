"""Stand-ins for AssemblyAI and Anthropic, so tests need no keys and cost nothing."""

import json

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse, StreamingResponse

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
        self.emails: list[dict] = []
        self.email_status = 202
        self.email_answer: dict = {"workflows": 1, "emails": [{"id": "e1", "status": "queued"}]}
        # Composio, which holds people's calendar sign-ins.
        self.setups: list[dict] = []
        self.linked: dict[str, dict] = {}  # connected accounts, by id
        self.links: list[dict] = []
        self.reads: list[dict] = []
        self.calendar_status = 200
        self.visits: dict = {"items": []}
        app = self.app

        def composio(request: Request):
            return None if request.headers.get("x-api-key") == "composio-key" else JSONResponse(
                {"error": {"slug": "Auth_Invalid", "message": "secret detail"}}, 401)

        @app.get("/api/v3/auth_configs")
        async def find_setups(request: Request, toolkit_slug: str):
            return composio(request) or {"items": [s for s in self.setups if s["toolkit"] == toolkit_slug]}

        @app.post("/api/v3/auth_configs")
        async def make_setup(request: Request):
            body = await request.json()
            setup = {"id": f"ac_{len(self.setups)}", "name": body["auth_config"]["name"], "toolkit": body["toolkit"]["slug"],
                     "scopes": body["auth_config"]["credentials"]["scopes"], "status": "ENABLED"}
            self.setups.append(setup)
            return composio(request) or JSONResponse({"auth_config": setup}, 201)

        @app.post("/api/v3/connected_accounts/link")
        async def link(request: Request):
            body = await request.json()
            account = f"ca_{len(self.links)}"
            self.links.append(body)
            self.linked[account] = {"id": account, "status": "INITIATED", "user": body["user_id"]}
            return composio(request) or JSONResponse(
                {"redirect_url": f"{request.base_url}consent/{account}", "connected_account_id": account}, 201)

        @app.get("/consent/{account}")
        async def consent(account: str):
            """What Google and the person do together, in one step."""
            self.linked[account]["status"] = "ACTIVE"
            return RedirectResponse(f"{self.links[int(account[3:])]['callback_url']}&status=success&connected_account_id={account}", 303)

        @app.get("/api/v3/connected_accounts/{account}")
        async def linked(account: str):
            return self.linked.get(account) or JSONResponse({"error": {"slug": "NotFound"}}, 404)

        @app.delete("/api/v3/connected_accounts/{account}")
        async def unlink(account: str):
            return {"success": True} if self.linked.pop(account, None) else JSONResponse({"error": {"slug": "NotFound"}}, 404)

        @app.post("/api/v3/tools/execute/proxy")
        async def proxy(request: Request):
            body = await request.json()
            self.reads.append(body)
            account = self.linked.get(body["connected_account_id"])
            if not account or account["user"] != body["user_id"]:
                return JSONResponse({"error": {"slug": "NotFound"}}, 404)
            return {"status": self.calendar_status, "data": self.visits if self.calendar_status == 200 else {"error": "x"}}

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

        @app.post("/api/v1/events")
        async def event(request: Request):
            self.emails.append(await request.json())
            return JSONResponse(self.email_answer, self.email_status)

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
