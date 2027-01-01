"""Settings, read from environment variables once at start-up."""

import os
from dataclasses import dataclass

NOTE_MODEL = "claude-opus-5-6"
SPEECH_MODEL = "assemblyai-stt-3-7"
LIVE_MODEL = "assemblyai-stt-3-7-realtime"
# For the studio, which has no screen for them. People with an account always have "ask" and "live".
EXTRAS = ("check", "ask", "live")


@dataclass(frozen=True)
class Settings:
    anthropic_key: str = ""
    assemblyai_key: str = ""
    claude_model: str = NOTE_MODEL
    assemblyai_url: str = "https://api.assemblyai.com"
    assemblyai_token_url: str = "https://token.assemblyai.com"
    assemblyai_live_url: str = "wss://streaming.assemblyai.com"
    extras: frozenset[str] = frozenset()
    passcode: str = ""
    # With both set, the first opens the app and the second the landing page.
    app_domain: str = ""
    site_domain: str = ""
    google_id: str = ""
    google_secret: str = ""
    google_url: str = "https://accounts.google.com/o/oauth2/v2/auth"
    google_token_url: str = "https://oauth2.googleapis.com/token"
    daily_limit: int = 100
    account_daily_limit: int = 100
    # Anybody with a Google account can join, so this is the most that all accounts can spend together.
    total_daily_limit: int = 300
    new_accounts_daily: int = 50
    # Where accounts and notes are saved, and the key they are encrypted with.
    data_dir: str = ""
    data_key: str = ""
    version: str = ""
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

    @property
    def accounts_on(self) -> bool:
        return bool(self.data_dir and self.data_key)

    @property
    def google_on(self) -> bool:
        return bool(self.accounts_on and self.google_id and self.google_secret)

    def extra_live(self, name: str) -> bool:
        return name in self.extras and (self.speech_live if name == "live" else self.notes_live)


def from_env() -> Settings:
    def get(name: str, default: str = "") -> str:
        return os.environ.get(name, "").strip() or default

    extras = frozenset(get("SEVAWELL_EXTRAS").replace(",", " ").lower().split())
    if unknown := extras - set(EXTRAS):
        raise ValueError(f"SEVAWELL_EXTRAS has {', '.join(sorted(unknown))}. Choose from: {', '.join(EXTRAS)}")
    return Settings(
        anthropic_key=get("ANTHROPIC_API_KEY"),
        assemblyai_key=get("ASSEMBLYAI_API_KEY"),
        version=get("SEVAWELL_VERSION"),
        claude_model=get("SEVAWELL_CLAUDE_MODEL", NOTE_MODEL),
        extras=extras,
        assemblyai_url=get("ASSEMBLYAI_BASE_URL", Settings.assemblyai_url).rstrip("/"),
        passcode=get("SEVAWELL_PASSCODE"),
        app_domain=get("SEVAWELL_DOMAIN").lower(),
        site_domain=get("SEVAWELL_SITE_DOMAIN").lower(),
        data_dir=get("SEVAWELL_DATA_DIR"),
        data_key=get("SEVAWELL_DATA_KEY"),
        google_id=get("GOOGLE_CLIENT_ID"),
        google_secret=get("GOOGLE_CLIENT_SECRET"),
        total_daily_limit=int(get("SEVAWELL_TOTAL_DAILY_LIMIT", str(Settings.total_daily_limit))),
        account_daily_limit=int(get("SEVAWELL_ACCOUNT_DAILY_LIMIT", str(Settings.account_daily_limit))),
        daily_limit=int(get("SEVAWELL_DAILY_LIMIT", str(Settings.daily_limit))),
    )
