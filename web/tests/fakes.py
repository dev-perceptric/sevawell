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
        # Zernio, which holds people's calendar sign-ins.
        self.profiles: dict[str, str] = {}  # id of ours → id of theirs
        self.linked: dict[str, dict] = {}  # connected accounts, by id
        self.links: list[dict] = []
        self.calendar_status = 200
        self.scopes = True
        self.mailbox = ""  # which of their calendars somebody picks
        self.visits: list[dict] = []
        self.reads: list[dict] = []
        self.stale = False
        self.slots: list[str] = []
        self.asked: dict = {}  # the last question about free times
        self.events: dict[str, dict] = {}
        self.busy: list[dict] = []
        self.broken: dict = {}  # an error on one of somebody's calendars
        self.once: dict[str, str] = {}
        self.lose_answers = 0
        self.teams = True
        app = self.app

        def zernio(request: Request, account: str = "x"):
            if request.headers.get("authorization") != "Bearer zernio-key":
                return JSONResponse({"error": {"code": "invalid_api_key", "message": "secret detail"}}, 401)
            if request.method in ("POST", "DELETE") and "idempotency-key" not in request.headers and "/calendars/" not in str(request.url) \
                    and "/connections" not in str(request.url):
                return JSONResponse({"error": {"code": "missing_required_field"}}, 400)
            if account != "x" and account not in self.linked:
                return JSONResponse({"error": {"code": "resource_not_found"}}, 404)
            if account != "x" and self.calendar_status != 200:
                return JSONResponse({"error": {"code": "provider_unavailable", "message": "secret detail"}}, self.calendar_status)
            return None

        @app.get("/v2/profiles")
        async def find_profiles(request: Request, externalId: str):
            mine = self.profiles.get(externalId)
            return zernio(request) or {"data": [{"id": mine, "externalId": externalId}] if mine else []}

        @app.post("/v2/profiles")
        async def make_profile(request: Request):
            body, refused = await request.json(), zernio(request)
            if refused:
                return refused
            assert body["contentRetention"] == "none"
            self.profiles[body["externalId"]] = f"p{len(self.profiles)}"
            return JSONResponse({"id": self.profiles[body["externalId"]]}, 201)

        @app.delete("/v2/profiles/{profile}")
        async def drop_profile(request: Request, profile: str):
            if any(a["profile"] == profile for a in self.linked.values()):
                return JSONResponse({"error": {"code": "invalid_resource_state"}}, 409)
            self.profiles = {k: v for k, v in self.profiles.items() if v != profile}
            return zernio(request) or JSONResponse({"id": "job"}, 202)

        @app.post("/v2/connections")
        async def connect(request: Request):
            body = await request.json()
            self.links.append({**body, "status": "awaiting_authorization", "accountIds": []})
            at = len(self.links) - 1
            return zernio(request) or JSONResponse(
                {"id": f"c{at}", "status": "awaiting_authorization", "authUrl": f"{request.base_url}consent/{at}"}, 201)

        @app.get("/consent/{at}")
        async def consent(at: int):
            self.agree(at)
            return RedirectResponse(f"{self.links[at]['redirectUrl']}&connected=google&connectionId=c{at}", 303)

        @app.get("/v2/connections/{connection}")
        async def connection(request: Request, connection: str):
            return zernio(request) or self.links[int(connection[1:])]

        @app.get("/v2/accounts")
        async def list_accounts(request: Request, profileId: str):
            return zernio(request) or {"data": [{"id": k} for k, a in self.linked.items() if a["profile"] == profileId]}

        @app.get("/v2/accounts/{account}")
        async def read_account(request: Request, account: str):
            found = self.linked.get(account)
            return zernio(request) or (found if found else JSONResponse({"error": {"code": "resource_not_found"}}, 404))

        @app.delete("/v2/accounts/{account}")
        async def unlink(request: Request, account: str):
            return zernio(request) or (JSONResponse({"id": "job"}, 202) if self.linked.pop(account, None)
                                       else JSONResponse({"error": {"code": "resource_not_found"}}, 404))

        @app.get("/v2/calendars")
        async def list_calendars(request: Request, accountId: str):
            refused = None if self.scopes else JSONResponse({"error": {"code": "account_scope_missing"}}, 412)
            return refused or zernio(request, accountId) or {"data": []}

        @app.get("/v2/calendars/events")
        async def list_events(request: Request, accountId: str):
            self.reads.append(dict(request.query_params))
            return zernio(request, accountId) or {"data": self.visits, "pagination": {"hasMore": False}, **({"stale": True} if self.stale else {})}

        @app.post("/v2/calendars/availability-queries")
        async def availability(request: Request):
            self.asked = await request.json()
            busy = [e["start"] for e in self.events.values()]
            return zernio(request, self.asked["participants"][0]["accountId"]) or {
                "timeSlots": [{"from": s, "to": s} for s in self.slots if s not in busy]}

        @app.post("/v2/calendars/free-busy-queries")
        async def free_busy(request: Request):
            self.read = (await request.json())["accounts"]
            busy = self.busy + [{"start": e["start"], "end": e["end"]} for e in self.events.values()]
            return zernio(request, self.read[0]["accountId"]) or {"data": [
                {"accountId": a["accountId"], "busy": busy, "calendars": [{"id": "primary", "busy": busy, **self.broken}]} for a in self.read]}

        @app.post("/v2/calendars/events")
        async def create_event(request: Request):
            body, once = await request.json(), request.headers["idempotency-key"]
            refused = zernio(request, body["accountId"])
            if refused:
                return refused
            if body.get("conferencing") == "teams" and not self.teams:
                return JSONResponse({"error": {"code": "invalid_field_value"}}, 400)
            if once not in self.once:
                self.once[once] = f"e{len(self.once)}"
                self.events[self.once[once]] = {**body, "id": self.once[once], "status": "confirmed", "conferencing": {
                    "provider": "google_meet", "url": "https://meet.google.com/abc"} if body.get("conferencing") else None}
            if self.lose_answers:
                self.lose_answers -= 1
                status, code = (504, "provider_unavailable") if self.lose_answers % 2 else (409, "idempotency_conflict")
                return JSONResponse({"error": {"code": code}}, status, headers={"Retry-After": "0"})
            return JSONResponse(self.events[self.once[once]], 201)

        @app.api_route("/v2/calendars/events/{event}", methods=["GET", "PATCH", "DELETE"])
        async def one_event(request: Request, event: str):
            body = await request.json() if request.method == "PATCH" else dict(request.query_params)
            refused = zernio(request, body.pop("accountId"))
            if refused or event not in self.events:
                return refused or JSONResponse({"error": {"code": "resource_not_found"}}, 404)
            if request.method == "DELETE":
                return self.events.pop(event)
            self.events[event].update(body)
            return self.events[event]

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

    def agree(self, at: int = -1) -> str:
        """What Google and the person do together, in one step."""
        link = self.links[at]
        account = next((k for k, a in self.linked.items() if (a["profile"], a["platform"]) == (link["profileId"], link["platform"])
                        and a["mailbox"] == self.mailbox), f"a{len(self.links)}{self.mailbox}")
        self.linked[account] = {"id": account, "status": "connected", "needsReconnection": False, "profile": link["profileId"],
                                "platform": link["platform"], "mailbox": self.mailbox}
        link.update(status="connected", accountIds=[account])
        return account


app = Upstream().app
