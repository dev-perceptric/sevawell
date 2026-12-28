"""Settings, read from environment variables once at start-up."""

import os
from dataclasses import dataclass

NOTE_MODEL = "claude-opus-5-6"
SPEECH_MODEL = "assemblyai-stt-3-7"


@dataclass(frozen=True)
class Settings:
    anthropic_key: str = ""
    assemblyai_key: str = ""
    assemblyai_url: str = "https://api.assemblyai.com"
    passcode: str = ""
    # With both set, the first opens the app and the second the landing page.
    app_domain: str = ""
    site_domain: str = ""
    daily_limit: int = 100
    max_audio_bytes: int = 200 * 1024 * 1024
    poll_seconds: float = 3.0

    # Paid AI is reachable only behind a passcode: without one, anybody who finds
    # the address could spend the owner's money.
    @property
    def notes_live(self) -> bool:
        return bool(self.anthropic_key and self.passcode)

    @property
    def speech_live(self) -> bool:
        return bool(self.assemblyai_key and self.passcode)


def from_env() -> Settings:
    def get(name: str, default: str = "") -> str:
        return os.environ.get(name, "").strip() or default

    return Settings(
        anthropic_key=get("ANTHROPIC_API_KEY"),
        assemblyai_key=get("ASSEMBLYAI_API_KEY"),
        assemblyai_url=get("ASSEMBLYAI_BASE_URL", Settings.assemblyai_url).rstrip("/"),
        passcode=get("SEVAWELL_PASSCODE"),
        app_domain=get("SEVAWELL_DOMAIN").lower(),
        site_domain=get("SEVAWELL_SITE_DOMAIN").lower(),
        daily_limit=int(get("SEVAWELL_DAILY_LIMIT", str(Settings.daily_limit))),
    )
