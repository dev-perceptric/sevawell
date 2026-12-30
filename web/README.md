# Sevawell web

The website and the server behind it, with two apps:

- **The demo**, at `app.example.com`: the desktop app's own interface (`app/renderer`), built for the
  browser by `app/vite.web.config.ts`. `app/web` stands in for the desktop side and holds a sample
  clinic. It calls no AI, and nothing is sent or saved.
- **The studio**, at `/studio/`: a small page that uses real AI, behind a passcode. It can record,
  upload or paste a session, transcribe it (AssemblyAI) and draft the note (Claude), using the same
  clinical templates as the desktop app (`src/templates.py`).

**Both are for made-up sessions.** They have no personal accounts, database,
access records or signed health-data agreements. Do not put real patient
information in it.

## Put it on the shared server

The server already runs Docker and Traefik. Point the web address at it first.
The landing page is served at `example.com` (and `www`) and the app at
`app.example.com`, so all three need an A record. For a domain at Namecheap,
`namecheap_dns.py` adds them and keeps the rest (it needs API access, with the address it runs from whitelisted):

    python3 namecheap_dns.py example.com www.example.com app.example.com 203.0.113.5

Then run this on the server. It asks for the web address, a
passcode and the AI keys, and you can skip the last three:

    curl -fsSL https://raw.githubusercontent.com/dev-perceptric/sevawell/main/web/install.sh -o sevawell-install.sh
    sudo bash sevawell-install.sh

It uses `/docker/sevawell`, containers named `sevawell` and a timer named
`sevawell-update`, and only reads the rest. Run it again to add keys you skipped. To change a setting,
edit `/docker/sevawell/web/.env` and run it again. To stop the site:
`cd /docker/sevawell/web && sudo docker compose down`.

A shared server is fine for the demo. Real patient information needs its own.

## Updates go live by themselves

Every two minutes the server looks at `main`. When there is a new version of the website and its
`web` tests have passed, it builds it and puts it live. If the new version does not start, the old
one comes back. The server fetches from GitHub, so GitHub holds no key to the server.

**So merging to `main` changes the live site.** Whoever can push to `main` can change what the app
does, including with sessions people type in, so keep that list short. A push cannot change what the
container may do on the server: after a change to `compose.yaml`, updates wait until someone runs
`install.sh` by hand.

- Which version is live: `https://app.example.com/healthz`
- What the updater did: `sudo journalctl -u sevawell-update --since today`
- Stop automatic updates: `sudo AUTO=off bash sevawell-install.sh`

An update signs everyone out and stops a transcription that is running.

## Put it on an empty server

With ports 80 and 443 free, copy `.env.example` to `.env`, fill it in, then:

    docker compose -f compose.yaml -f compose.own-server.yaml up -d --build

## Work on it

    pip install -r web/requirements.txt
    (cd web/site && npm ci && npm run build)
    (cd app && npm ci --ignore-scripts && npm run build:web)
    cp -r app/renderer/dist-web/. web/site/dist/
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

See [PLAN.md](PLAN.md) for the order we do this in, and for the AI that is built but switched off.

## Checking the AI

`install.sh` tries each key after it starts the app. To try them again, or to score the notes on
made-up sessions (usually under a dollar), run these in `/docker/sevawell/web`:

    sudo docker compose exec sevawell python -m web.server.check_ai
    sudo docker compose exec sevawell python -m web.quality --run --show

## Design system

The interface is built from [shadcn/ui](https://ui.shadcn.com) components, copied into
`web/site/src/components/ui` and changed to suit Sevawell. `web/site/src/theme.css` holds
the colours, type and corner sizes for every page. `/design/` shows all of it.

Add a component from `web/site` with `npx shadcn@latest add <name>`. Say no if it offers to
overwrite a file, because ours are changed. The new file uses our colours straight away.
