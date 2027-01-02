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
    daily_limit: int = 100
    account_daily_limit: int = 60
    # Anybody can join with an email address, so this is the most that all accounts can spend together.
    total_daily_limit: int = 300
    new_accounts_daily: int = 50
    # Recordings and live words cost the most, so they have limits of their own within those.
    speech_daily_limit: int = 30
    total_speech_daily_limit: int = 120
    # Claritia emails the sign-in codes. The owner can also enter this key on their account page (codes.py).
    # Without a key, people use the invite code and a password.
    claritia_key: str = ""
    claritia_url: str = "https://app.tryclaritia.com"
    # Zernio connects calendars. The owner enters its key on their account page (calendar.py).
    zernio_url: str = "https://api.zernio.com"
    calendar_daily_limit: int = 5000
    # Where accounts and notes are saved, and the key they are encrypted with.
    data_dir: str = ""
    data_key: str = ""
    # Any storage that speaks S3. Copies go there once a day, encrypted (backup.py).
    backup_bucket: str = ""
    backup_endpoint: str = ""
    backup_region: str = "auto"
    backup_id: str = ""
    backup_secret: str = ""
    backup_days: int = 30
    # Gets a short message when something is wrong, for example a Slack or Discord webhook (watch.py).
    alert_url: str = ""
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
        backup_bucket=get("SEVAWELL_BACKUP_BUCKET"),
        backup_endpoint=get("SEVAWELL_BACKUP_ENDPOINT").rstrip("/"),
        backup_region=get("SEVAWELL_BACKUP_REGION", Settings.backup_region),
        backup_id=get("SEVAWELL_BACKUP_ID"),
        backup_secret=get("SEVAWELL_BACKUP_SECRET"),
        backup_days=max(1, int(get("SEVAWELL_BACKUP_DAYS", str(Settings.backup_days)))),
        alert_url=get("SEVAWELL_ALERT_URL"),
        claritia_key=get("CLARITIA_API_KEY"),
        claritia_url=get("CLARITIA_BASE_URL", Settings.claritia_url).rstrip("/"),
        zernio_url=get("ZERNIO_BASE_URL", Settings.zernio_url).rstrip("/"),
        calendar_daily_limit=int(get("SEVAWELL_ZERNIO_DAILY_LIMIT", str(Settings.calendar_daily_limit))),
        total_daily_limit=int(get("SEVAWELL_TOTAL_DAILY_LIMIT", str(Settings.total_daily_limit))),
        account_daily_limit=int(get("SEVAWELL_ACCOUNT_DAILY_LIMIT", str(Settings.account_daily_limit))),
        daily_limit=int(get("SEVAWELL_DAILY_LIMIT", str(Settings.daily_limit))),
    )
