"""Drafts a clinical note from a transcript with Claude.

`template` is the text of a format. The built-in ones, and the safety rules that go
with them, are the desktop app's (src/templates.py).
"""

from typing import AsyncIterator

import anthropic

from web.server.claude import SOURCES, check_finished, plain_errors, session_text

SYSTEM = (
    "You draft clinical documentation for a licensed clinician, who checks and signs every note. "
    f"{SOURCES} "
    "If it is unclear who said something, or two statements disagree, say so in the note rather "
    "than choosing one.\n\n"
    "Base the note only on what was explicitly said or written. Write it in the main language of "
    "the session. Output only the note, as markdown, with no preamble."
)


def build_prompt(template: str, transcript: str, own_notes: str = "") -> str:
    return f"{template.strip()}\n\n{session_text(transcript, own_notes)}"


async def write_note(
    client: anthropic.AsyncAnthropic, model: str, template: str, transcript: str, own_notes: str = "",
) -> AsyncIterator[str]:
    with plain_errors():
        async with client.messages.stream(
            model=model,
            max_tokens=32000,
            system=SYSTEM,
            thinking={"type": "adaptive"},
            output_config={"effort": "medium"},
            messages=[{"role": "user", "content": build_prompt(template, transcript, own_notes)}],
        ) as stream:
            async for text in stream.text_stream:
                yield text
            reason = (await stream.get_final_message()).stop_reason
    check_finished(reason)
