"""The short version of a visit: a title, a summary and what to do next."""

import json

import anthropic

from web.server.claude import SOURCES, check_finished, plain_errors, session_text

SYSTEM = (
    "You write the short overview a clinician sees above a visit they have just held. "
    f"{SOURCES}\n\n"
    "Use only what was said or written. Never invent a score, diagnosis, medication, date or "
    "finding, and copy numbers exactly. Leave a list empty if there is nothing for it. Write in the "
    "main language of the session."
)

_LINES = {"type": "array", "items": {"type": "string"}}
SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "Two to six words on what the visit was about. No names of people."},
        "summary": {"type": "string", "description": "Two or three plain sentences."},
        "key_points": {**_LINES, "description": "The facts worth finding again, one short sentence each."},
        "action_items": {**_LINES, "description": "Next steps that were stated, with who does each if that was said."},
    },
    "required": ["title", "summary", "key_points", "action_items"],
    "additionalProperties": False,
}


TITLE = {"type": "object", "properties": {"title": SCHEMA["properties"]["title"]}, "required": ["title"], "additionalProperties": False}


async def write_overview(client: anthropic.AsyncAnthropic, model: str, transcript: str, own_notes: str = "", schema: dict = SCHEMA) -> dict:
    with plain_errors():
        async with client.messages.stream(
            model=model,
            max_tokens=16000,
            system=SYSTEM,
            thinking={"type": "adaptive"},
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
            messages=[{"role": "user", "content": session_text(transcript, own_notes)}],
        ) as stream:
            message = await stream.get_final_message()
    check_finished(message.stop_reason)
    return json.loads(next(b.text for b in reversed(message.content) if b.type == "text"))
