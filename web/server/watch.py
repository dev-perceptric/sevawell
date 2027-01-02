"""Notices when something is wrong, and says so without a word about any person.

`/statusz` answers 503 with short codes while something is wrong, for a service that looks at it from outside:
nothing on this server can report that the server itself is down. SEVAWELL_ALERT_URL gets a message as well.
"""

import logging
import shutil
import threading
import time
from typing import Optional

import httpx2 as httpx

from web.server.backup import Backups
from web.server.settings import Settings
from web.server.store import Store

log = logging.getLogger("sevawell.watch")
EVERY = 5 * 60
FAILURES = 3  # in a row, so that one bad minute at a provider wakes nobody
FORGET = 6 * 60 * 60
LOW_DISK = 5_000_000_000

SAY = {
    "database": "Notes can't be saved or opened. Look at this first.",
    "disk": "The disk is almost full. Once it is, notes can't be saved.",
    "backup": "There is no good backup from the last day and a half.",
    "notes": "The AI that writes notes keeps failing. Check the Anthropic account.",
    "speech": "Transcription keeps failing. Check the AssemblyAI account.",
    "leftover": "A recording could not be deleted at AssemblyAI. The server's log has its id. Delete it in their dashboard.",
}


class Watch:
    def __init__(self, settings: Settings, store: Optional[Store], backups: Optional[Backups]) -> None:
        self.settings, self.store, self.backups = settings, store, backups
        self._failed: dict[str, tuple[int, float]] = {}
        self._leftovers = 0
        self._told: set[str] = set()
        self._database = (0.0, True)
        self._lock = threading.Lock()
        self._end = threading.Event()

    def worked(self, service: str) -> None:
        self._failed.pop(service, None)

    def failed(self, service: str) -> None:
        self._failed[service] = (self._failed.get(service, (0, 0.0))[0] + 1, time.time())

    def left_over(self) -> None:
        self._leftovers += 1

    def database_works(self) -> bool:
        """Saves and reads one value. Remembered for ten seconds, because anybody may ask."""
        if not self.store:
            return True
        with self._lock:
            at, works = self._database
            if time.time() - at > 10:
                works = self.store.works()
                self._database = (time.time(), works)
            return works

    def problems(self) -> list[str]:
        found = []
        if not self.database_works():
            found.append("database")
        if self.store:
            if shutil.disk_usage(self.settings.data_dir).free < LOW_DISK or self.store.nearly_full():
                found.append("disk")
            if "database" not in found and self.backups and self.backups.late():
                found.append("backup")
        for service, (times, last) in list(self._failed.items()):
            if times >= FAILURES and time.time() - last < FORGET:
                found.append(service)
        if self._leftovers:
            found.append("leftover")
        return found

    def look(self) -> None:
        """Tells about each problem once when it starts, and once when it is over."""
        now = set(self.problems())
        for code in sorted(now - self._told):
            log.error("Problem: %s", SAY[code])
            if self._tell(f"Sevawell: {SAY[code]}"):
                self._told.add(code)
        for code in sorted(self._told - now):
            if self._tell(f"Sevawell: fixed. ({code})"):
                self._told.discard(code)

    def _tell(self, message: str) -> bool:
        if not self.settings.alert_url:
            return True
        try:
            # Slack and most others read "text", Discord reads "content".
            return httpx.post(self.settings.alert_url, json={"text": message, "content": message}, timeout=20).status_code < 400
        except httpx.HTTPError as error:
            log.error("An alert could not be sent: %s", type(error).__name__)
            return False

    def _run(self) -> None:
        while not self._end.wait(EVERY):
            # Each on its own: a broken database stops the backup, and that is just when somebody must be told.
            for work in (self.backups.tick if self.backups else None, self.look):
                try:
                    if work:
                        work()
                except Exception as error:
                    log.error("The watch stumbled: %s", type(error).__name__)

    def start(self) -> None:
        threading.Thread(target=self._run, daemon=True, name="watch").start()

    def stop(self) -> None:
        self._end.set()
