"""A follow-up email for the patient, drafted from a finished note. Sevawell never sends it."""

import json

import anthropic

from web.server.claude import SOURCES, check_finished, plain_errors

SYSTEM = (
    "You draft the follow-up email a clinician may send to a patient, or to the patient's family, after a visit. "
    f"{SOURCES} The note may hold mistakes too.\n\n"
    "Use only what the note says. Never invent a finding, diagnosis, medication, dose, date or piece of advice, and copy numbers "
    "exactly. Write to a reader without medical training: warm, calm and short, with plain words and no abbreviations. Thank them "
    "for coming, say in a few sentences what was covered, then list what they agreed to do next. Leave out anything the clinician "
    "wrote only for themselves, such as impressions, possible diagnoses that were not discussed, and billing codes. Leave out "
    "sensitive details that the next steps do not need, because email can be read by others. If there are no next steps in the "
    "note, do not make any up. Start with a greeting that has [Name] where the name goes, and end with [Your name]. Plain text, "
    "with a hyphen for each list item. Write in the main language of the note."
)

SCHEMA = {
    "type": "object",
    "properties": {
        "subject": {"type": "string", "description": "Short and neutral. Nothing about health, because others may see it."},
        "body": {"type": "string"},
    },
    "required": ["subject", "body"],
    "additionalProperties": False,
}


async def write_followup(client: anthropic.AsyncAnthropic, model: str, note: str) -> dict:
    with plain_errors():
        async with client.messages.stream(
            model=model,
            max_tokens=16000,
            system=SYSTEM,
            thinking={"type": "adaptive"},
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
            messages=[{"role": "user", "content": f"<note>\n{note.strip()}\n</note>"}],
        ) as stream:
            message = await stream.get_final_message()
    check_finished(message.stop_reason)
    return json.loads(next(b.text for b in reversed(message.content) if b.type == "text"))
