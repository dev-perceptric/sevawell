"""A signed note stays as it was. Later changes are added below it, with their own name and time.

The signature lives in the note itself, on the report that was signed, and only this server can put it there:
`unchanged` runs on every save, whatever the page sends.
"""

import secrets
import time
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

OURS = ("signed", "addenda")
MAX_ADDENDA = 100


class Locked(Exception):
    """The message is for the person."""


class Signature(BaseModel):
    report: str = Field(min_length=1, max_length=100)
    # What the person saw when they signed, so nobody signs words that another window just changed.
    content: str = Field(min_length=1, max_length=400_000)
    name: str = Field(pattern=r"\S\s*\S", max_length=120)


class Addendum(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    report: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=1, max_length=20_000)
    name: str = Field(min_length=2, max_length=120)


def _reports(body: Optional[dict]) -> list[dict]:
    found = (body or {}).get("reports")
    return [r for r in found if isinstance(r, dict)] if isinstance(found, list) else []


def signed_reports(body: Optional[dict]) -> dict[str, dict]:
    return {str(r.get("id")): r for r in _reports(body) if r.get("signed")}


def unchanged(before: Optional[dict], after: dict) -> None:
    """Raises Locked if a save would change a signed report, drop it, or make up a signature."""
    kept, now = signed_reports(before), [r for r in _reports(after)]
    for name, report in kept.items():
        if [r for r in now if str(r.get("id")) == name] != [report]:
            raise Locked("This note is signed, so it can’t be changed. Add an addendum instead.")
    for report in now:
        if str(report.get("id")) not in kept and any(key in report for key in OURS):
            raise Locked("Only Sevawell can sign a note.")


def _find(body: dict, report: str) -> dict:
    found = next((r for r in _reports(body) if r.get("id") == report), None)
    if not found:
        raise Locked("That note isn’t here any more.")
    return found


def _stamp() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def sign(body: dict, asked: Signature, email: str) -> None:
    report = _find(body, asked.report)
    if report.get("signed"):
        raise Locked("This note is already signed.")
    if report.get("content") != asked.content:
        raise Locked("This note changed in another window. Read it again, then sign it.")
    report["signed"] = {"name": " ".join(asked.name.split()), "email": email, "at": _stamp()}
    report["addenda"] = []


def add(body: dict, asked: Addendum, email: str) -> None:
    report = _find(body, asked.report)
    if not report.get("signed"):
        raise Locked("This note isn’t signed yet, so you can still change it.")
    if len(report["addenda"]) >= MAX_ADDENDA:
        raise Locked("This note has as many addenda as it can hold.")
    report["addenda"].append({"id": f"a-{secrets.token_hex(8)}", "text": asked.text.strip(),
                              "name": " ".join(asked.name.split()), "email": email, "at": _stamp()})
