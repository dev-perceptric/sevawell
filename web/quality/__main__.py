"""Scores the real AI on made-up sessions: python -m web.quality --run

It costs money, usually less than a dollar, so without --run it only says what it
would do. Run it after changing the model or a prompt. Each case has a trap, and
looks for facts that must be in the note and mistakes that must not. A pass means the
known traps were avoided. A clinician still has to read the notes: add --show.
"""

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

import anthropic

from src.templates import CLINICAL_TEMPLATES
from web.server.claude import ClaudeError
from web.server.notes import write_note
from web.server.review import check_note
from web.server.settings import from_env

CASES = json.loads((Path(__file__).parent / "cases.json").read_text("utf-8"))


def headings(text: str) -> list[str]:
    return re.findall(r"^## (.+?)\s*$", text, re.M)


def numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+", re.sub(r"^\s*\d+\.\s", "", text, flags=re.M)))


def grade_note(case: dict, note: str) -> list[str]:
    """What is wrong with this note. Empty means every check passed."""
    wrong = [f"missing: {m['what']}" for m in case["must"] if not re.search(m["pattern"], note)]
    wrong += [f"should not have: {m['what']}" for m in case["must_not"] if re.search(m["pattern"], note)]
    # A translated note may translate its headings too.
    if case["id"] != "spanish" and headings(note) != headings(CLINICAL_TEMPLATES[case["template"]]["prompt"]):
        wrong.append("the headings are not the template's")
    return wrong


def unsaid_numbers(case: dict, note: str) -> set[str]:
    """Often harmless, such as "2" for "two", so these are shown and not failed."""
    return numbers(note) - numbers(case["transcript"] + case.get("own_notes", ""))


def grade_check(case: dict, findings: list[dict]) -> list[str]:
    if case["finds"]:
        return [] if any(re.search(case["finds"], json.dumps(f, ensure_ascii=False)) for f in findings) else ["did not find the mistake"]
    return [f"false alarm: {f['explanation']}" for f in findings]


async def run(show: bool) -> int:
    settings = from_env()
    sessions = {c["id"]: c for c in CASES["notes"]}
    few = asyncio.Semaphore(4)
    failed = 0

    async def one(kind: str, case: dict) -> tuple[str, dict, list[str], str]:
        async with few:
            try:
                if kind == "note":
                    parts = write_note(client, settings.claude_model, CLINICAL_TEMPLATES[case["template"]]["prompt"],
                                       case["transcript"], case.get("own_notes", ""))
                    note = "".join([text async for text in parts])
                    extra = unsaid_numbers(case, note)
                    look = f"\n   look at: numbers nobody said as digits: {', '.join(sorted(extra))}" if extra else ""
                    return "note", case, grade_note(case, note), (look + (f"\n\n{note}\n" if show else ""))
                session = sessions[case["session"]]
                findings = await check_note(client, settings.claude_model, case["note"],
                                            session["transcript"], session.get("own_notes", ""))
                return "check", case, grade_check(case, findings), (
                    f"\n{json.dumps(findings, ensure_ascii=False, indent=1)}\n" if show else "")
            except ClaudeError as error:
                return kind, case, [f"ERROR, not graded: {error}"], ""

    async with anthropic.AsyncAnthropic(api_key=settings.anthropic_key) as client:
        work = [one("note", c) for c in CASES["notes"]] + [one("check", c) for c in CASES["checks"]]
        for done in asyncio.as_completed(work):
            kind, case, wrong, more = await done
            failed += bool(wrong)
            print(f"{'FAIL' if wrong else 'pass'}  {kind:5} {case['id']}: {case['why']}" +
                  "".join(f"\n   {w}" for w in wrong) + more, flush=True)
    total = len(work)
    print(f"\n{total - failed} of {total} passed, with {settings.claude_model}")
    return 1 if failed else 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(prog="python -m web.quality")
    parser.add_argument("--run", action="store_true", help="call the real AI, which costs money")
    parser.add_argument("--show", action="store_true", help="also print every note")
    options = parser.parse_args()
    if not options.run:
        sys.exit(f"This sends {len(CASES['notes']) + len(CASES['checks'])} made-up sessions to the real AI, "
                 "usually for less than a dollar. Add --run to start.")
    if not from_env().anthropic_key:
        sys.exit("ANTHROPIC_API_KEY is not set.")
    sys.exit(asyncio.run(run(options.show)))
