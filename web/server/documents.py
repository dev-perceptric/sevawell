"""Reads the text of a document somebody wants to ask about: PDF, Word, text, Markdown or CSV.

A file can be made to use up memory or time as it is opened, so each is read by a separate program with
little room and none of the keys. The file waits in the container's memory and is gone afterwards.
"""

import json
import logging
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAX_FILE = 10 * 1024 * 1024
SECONDS = 40  # Traefik gives a request a minute
MEMORY = 400 * 1024 * 1024
TYPES = (".pdf", ".docx", ".txt", ".md", ".csv")
_reading = threading.BoundedSemaphore(1)
log = logging.getLogger("sevawell.documents")

READER = """
import resource, sys
resource.setrlimit(resource.RLIMIT_AS, ({memory}, {memory}))
resource.setrlimit(resource.RLIMIT_CPU, ({seconds}, {seconds}))
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
sys.path.insert(0, sys.argv[1])
from src.attachments import run_extract_attachment
run_extract_attachment(sys.argv[2])
"""


class DocumentError(Exception):
    """Carries a message that is safe to show to the person using the app."""


def read_document(name: str, data: bytes) -> dict:
    """`{name, kind, chars, text, truncated}`"""
    suffix = Path(name).suffix.lower()
    if suffix not in TYPES:
        raise DocumentError("Sevawell can read PDF, Word (.docx), text, Markdown and CSV files.")
    if not _reading.acquire(timeout=15):
        raise DocumentError("Sevawell is busy right now. Try again in a moment.")
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix) as file:
            file.write(data)
            file.flush()
            done = subprocess.run(
                [sys.executable, "-I", "-X", "utf8", "-c", READER.format(memory=MEMORY, seconds=SECONDS), str(ROOT), file.name],
                capture_output=True, timeout=SECONDS, env={}, check=False)
    except subprocess.TimeoutExpired as error:
        raise DocumentError("This document takes too long to read. Try a shorter one.") from error
    finally:
        _reading.release()
    try:
        found = json.loads(done.stdout)
    except ValueError as error:
        log.error("A document could not be read: exit %s", done.returncode)
        raise DocumentError("This document couldn’t be read. Try saving it as a smaller PDF or a text file.") from error
    if not found.pop("success", False):
        raise DocumentError(found.get("error") or "This document couldn’t be read.")
    return {**found, "name": Path(name).name[:120]}
