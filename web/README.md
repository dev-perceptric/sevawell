# Sevawell web

The website, the web app and the server behind them. It can record, upload or
paste a session, transcribe it (AssemblyAI) and draft the note (Claude), using
the same clinical templates as the desktop app (`src/templates.py`).

**This is a demo for made-up sessions.** It has no personal accounts, database,
access records or signed health-data agreements. Do not put real patient
information in it.

## Put it on a server

You need a Linux server with [Docker](https://docs.docker.com/engine/install/),
ports 80 and 443 open, and a domain whose DNS record points at the server.

1. Get the code: `git clone https://github.com/dev-perceptric/sevawell && cd sevawell/web`
2. Copy the settings: `cp .env.example .env && chmod 600 .env`
3. Edit `.env`. Set the domain, and the passcode and keys if you have them.
4. Start it: `docker compose up -d --build`

HTTPS is set up automatically. To update: `git pull`, then step 4 again.
Without keys, the landing page and the sample sessions still work.

## Work on it

    pip install -r web/requirements.txt
    (cd web/site && npm ci && npm run build)
    uvicorn --factory web.server.app:create_app        # http://127.0.0.1:8000
    python -m unittest discover -s web/tests -t .      # needs no keys

`npm run dev` in `web/site` serves the pages with live reload and sends `/api`
to port 8000. The server runs as one process: the sign-in key and the daily
limit are kept in memory and reset when it restarts.

## Where data goes

- Audio is held in a temporary file, sent to AssemblyAI, and then deleted there
  with its transcript. If a delete fails, the job id is logged.
- Transcripts and notes stay in the browser tab. The server does not store or log them.
- Claude Opus 5.6 needs 30-day retention at Anthropic.

## Before real patients

Personal logins, encrypted storage, access records, client consent, deletion and
backups, a signed agreement (BAA) with AssemblyAI, Anthropic and the host, an
outside security review, and testing by clinicians.
