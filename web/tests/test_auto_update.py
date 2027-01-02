"""The automatic update, with a real git repository and a stand-in for docker."""

import json
import os
import subprocess
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "auto-update.sh"
# Remembers images in files. A version called "broken" builds but never answers.
DOCKER = """#!/usr/bin/env bash
echo "$SEVAWELL_VERSION $*" >> "$FAKE/calls"
case "$*" in
  *" ps -q "*) [ -e "$FAKE/running" ] && echo container ;;
  "inspect "*) cat "$FAKE/running" ;;
  "image inspect"*) cat "$FAKE/${!#}" 2>/dev/null ;;
  "image rm"*) echo "$3" >> "$FAKE/removed" ;;
  "tag "*) echo "$2" > "$FAKE/$3" ;;
  *" build "*) cat web/page > "$FAKE/sevawell-web:latest"; [ "$(cat web/page)" != unbuildable ] ;;
  *" up "*) cp "$FAKE/sevawell-web:latest" "$FAKE/running" ;;
  *find_spec*) [ -e "$FAKE/old" ] && exit 1; exit 0 ;;
  *busyz*) cat "$FAKE/busy" 2>/dev/null || exit 1; echo 0 > "$FAKE/busy" ;;
  *" snapshot"*) [ ! -e "$FAKE/full" ] && cp "$FAKE/running" "$FAKE/copied" ;;
  *" exec "*) [ "$(cat "$FAKE/running")" != broken ] ;;
esac
"""


class AutoUpdateTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        self.source, self.live, self.fake = self.home / "source", self.home / "live", self.home / "fake"
        self.fake.mkdir()
        (self.fake / "docker").write_text(DOCKER)
        (self.fake / "docker").chmod(0o755)
        self.conclusions: list = ["success"]
        test = self

        class Api(BaseHTTPRequestHandler):
            def do_GET(self):
                sha = self.path.rsplit("head_sha=", 1)[1]
                self.send_response(200)
                self.end_headers()
                self.wfile.write(json.dumps({"workflow_runs": [
                    {"head_sha": sha, "conclusion": c} for c in test.conclusions]}).encode())

            def log_message(self, *_):
                pass

        api = HTTPServer(("127.0.0.1", 0), Api)
        threading.Thread(target=api.serve_forever, daemon=True).start()
        self.addCleanup(api.server_close)
        self.addCleanup(api.shutdown)
        self.env = {
            "PATH": f"{self.fake}:{os.environ['PATH']}", "HOME": str(self.home), "FAKE": str(self.fake),
            "DIR": str(self.live), "STATE": str(self.home / "state"), "LOCK": str(self.home / "lock"),
            "API": f"http://127.0.0.1:{api.server_port}", "WAIT": "1", "PATIENCE": "20", "NO_PROXY": "*",
            "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com",
            "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.com",
        }
        self.git("init", "-q", "-b", "main", str(self.source), at=self.home)
        self.first = self.push(page="one", compose="safe")
        self.git("clone", "-q", "--depth", "1", f"file://{self.source}", str(self.live), at=self.home)
        for name in ("sevawell-web:latest", "running"):
            (self.fake / name).write_text("one\n")

    def git(self, *args: str, at: Path) -> str:
        return subprocess.run(["git", *args], cwd=at, env=self.env, check=True, capture_output=True, text=True).stdout.strip()

    def push(self, **files: str) -> str:
        for name, text in files.items():
            path = self.source / {"page": "web/page", "compose": "web/compose.yaml", "caddy": "web/Caddyfile", "readme": "README.md"}[name]
            path.parent.mkdir(exist_ok=True)
            path.write_text(text + "\n")
        self.git("add", "-A", at=self.source)
        self.git("commit", "-qm", "x", at=self.source)
        return self.git("rev-parse", "HEAD", at=self.source)

    def update(self) -> str:
        done = subprocess.run(["bash", str(SCRIPT)], env=self.env, capture_output=True, text=True, timeout=30)
        self.assertEqual(done.stderr, "")
        return done.stdout

    def now(self) -> tuple[str, str]:
        return self.git("rev-parse", "HEAD", at=self.live), (self.fake / "running").read_text().strip()

    def test_a_tested_version_goes_live_and_older_images_are_cleaned_up(self) -> None:
        self.assertEqual(self.update(), "")
        second = self.push(page="two")
        self.assertIn("is live", self.update())
        self.assertEqual(self.now(), (second, "two"))
        self.assertIn(f"{second[:8]} compose", (self.fake / "calls").read_text())
        self.assertFalse((self.fake / "removed").exists())
        third = self.push(page="three")
        self.update()
        self.assertEqual(self.now(), (third, "three"))
        self.assertEqual((self.fake / "removed").read_text(), "one\n")

    def test_it_waits_for_the_tests(self) -> None:
        second = self.push(page="two")
        for self.conclusions in ([], [None], ["failure"]):
            self.update()
            self.assertEqual(self.now(), (self.first, "one"))
        self.conclusions = ["failure", "success"]
        self.update()
        self.assertEqual(self.now(), (second, "two"))

    def test_a_version_that_does_not_build_or_start_is_undone_once(self) -> None:
        for page in ("broken", "unbuildable"):
            self.push(page=page)
            self.assertIn("is running again", self.update())
            self.assertEqual(self.now(), (self.first, "one"))
            self.assertEqual(self.update(), "")
        self.assertEqual((self.fake / "removed").read_text(), "broken\nunbuildable\n")
        fixed = self.push(page="fixed")
        self.update()
        self.assertEqual(self.now(), (fixed, "fixed"))

    def test_a_push_cannot_change_what_the_container_may_do(self) -> None:
        self.push(page="two", compose="privileged")
        self.assertIn("by hand", self.update())
        self.push(page="three")
        self.assertIn("by hand", self.update())
        self.assertEqual(self.now(), (self.first, "one"))

    def test_the_notes_are_copied_first(self) -> None:
        (self.fake / "full").touch()
        second = self.push(page="two")
        self.assertIn("could not be copied", self.update())
        self.assertEqual(self.now(), (self.first, "one"))
        self.assertEqual((self.fake / "sevawell-web:latest").read_text(), "one\n")
        (self.fake / "full").unlink()
        self.assertIn("is live", self.update())
        self.assertEqual(self.now(), (second, "two"))
        self.assertEqual((self.fake / "copied").read_text(), "one\n")

    def test_an_update_that_was_cut_off_does_not_become_the_way_back(self) -> None:
        (self.fake / "sevawell-web:latest").write_text("never tried\n")
        self.push(page="broken")
        self.assertIn("is running again", self.update())
        self.assertEqual(self.now(), (self.first, "one"))

    def test_it_waits_for_people_who_are_busy(self) -> None:
        (self.fake / "busy").write_text("2\n")
        self.push(page="two")
        self.assertIn("is live", self.update())
        calls = (self.fake / "calls").read_text()
        self.assertEqual(calls.count("busyz"), 2)
        self.assertLess(calls.rindex("busyz"), calls.index(" snapshot"))
        self.assertLess(calls.index(" snapshot"), calls.index(" up "))

    def test_a_version_without_backups_can_still_be_updated(self) -> None:
        (self.fake / "old").touch()
        (self.fake / "full").touch()
        self.push(page="two")
        self.assertIn("is live", self.update())

    def test_a_server_of_its_own_keeps_its_own_setup(self) -> None:
        self.env["OWN_SERVER"] = "yes"
        self.push(page="two")
        self.update()
        self.assertIn("-f web/compose.yaml -f web/compose.own-server.yaml up", (self.fake / "calls").read_text())
        self.push(caddy="other")
        self.assertIn("by hand", self.update())

    def test_other_changes_do_not_restart_the_website(self) -> None:
        self.push(readme="x")
        self.assertIn("changes nothing", self.update())
        self.assertEqual(self.now(), (self.first, "one"))


if __name__ == "__main__":
    unittest.main()
