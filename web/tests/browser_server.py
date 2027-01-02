"""The real server with the built website and stand-ins for the AI, for app/web/browser. Nothing is kept after it stops.

    python -m web.tests.browser_server 8765
"""

import json
import os
import sys
import tempfile

import uvicorn

from web.server.app import create_app
from web.server.settings import Settings
from web.tests.fakes import NOTE, Upstream
from web.tests.test_accounts import KEY
from web.tests.test_web import LiveServer

OVERVIEW = {"title": "Practice review", "summary": "Practice went well this week.", "key_points": ["Four nights"], "action_items": ["Same cards"]}
FINDINGS = {"findings": [{"kind": "left_out", "note_says": "", "session_says": "Four nights.", "explanation": "How often they practised isn’t in the plan."}]}


class Ai(Upstream):
    """Answers each kind of question with something that fits it."""

    @property
    def blocks(self) -> list[dict]:
        wanted = self.message.get("output_config", {}).get("format", {}).get("schema", {}).get("properties", {})
        text = json.dumps(FINDINGS) if "findings" in wanted else json.dumps(OVERVIEW) if "summary" in wanted else NOTE
        return [{"type": "text", "text": text}]

    @blocks.setter
    def blocks(self, _value) -> None:
        pass


def main() -> None:
    upstream = LiveServer(Ai().app)
    os.environ["ANTHROPIC_BASE_URL"] = upstream.url
    with tempfile.TemporaryDirectory() as folder:
        app = create_app(Settings(anthropic_key="k", assemblyai_key="k", assemblyai_url=upstream.url, assemblyai_token_url=upstream.url,
                                  passcode="open sesame", poll_seconds=0.1, data_dir=folder, data_key=KEY))
        uvicorn.run(app, port=int(sys.argv[1]), log_level="warning")


if __name__ == "__main__":
    main()
