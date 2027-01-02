# Sevawell web

The website and the server behind it, with three apps:

- **The app**, at `app.example.com`: the desktop app's own interface (`app/renderer`), built for the
  browser by `app/vite.web.config.ts`. People sign in, record a visit, and get a transcript and notes,
  which are saved in their account. `app/web/account` stands in for the desktop side. Without
  `SEVAWELL_DATA_KEY` there are no accounts, and this address shows the demo.
- **The demo**, at `/demo/`: the same interface with a sample clinic. It calls no AI, and nothing is
  sent or saved.
- **The studio**, at `/studio/`: a small page that uses real AI, behind a passcode. It can record,
  upload or paste a session, transcribe it (AssemblyAI) and draft the note (Claude), using the same
  clinical templates as the desktop app (`src/templates.py`).

**All three are for practice sessions only.** The signed health-data agreements, a server of our
own and an outside security test are still to come. Do not put real patient information in them.

## Put it on the shared server

The server already runs Docker and Traefik. Point the web address at it first.
The landing page is served at `example.com` (and `www`) and the app at
`app.example.com`, so all three need an A record. For a domain at Namecheap,
`namecheap_dns.py` adds them and keeps the rest (it needs API access, with the address it runs from whitelisted):

    python3 namecheap_dns.py example.com www.example.com app.example.com 203.0.113.5

Then run this on the server. It asks for the web address, an invite code and the AI keys. You can
skip the last three: it makes an invite code for you, and you can add the keys later:

    curl -fsSL https://raw.githubusercontent.com/dev-perceptric/sevawell/main/web/install.sh -o sevawell-install.sh
    sudo bash sevawell-install.sh

It uses `/docker/sevawell`, containers named `sevawell` and a timer named
`sevawell-update`, and only reads the rest. Run it again to add keys you skipped. To change a setting,
edit `/docker/sevawell/web/.env` and run it again. To stop the site:
`cd /docker/sevawell/web && sudo docker compose down`.

Afterwards, open the app and choose "Create an account". People need the invite code for that.

### Sign-in codes by email

With a Claritia key, people type their email and get an 8-digit code, and nobody needs an invite or a password.

1. In Claritia, add your domain under Emails, Domains, and wait until its records are verified.
2. Make a transactional email that starts on the event `sign_in_code`, with the code in it as `{{event.code}}`. Leave "Hide
   details after sending" on, then publish it.
3. In Settings, make an API key that can only send events (`events:write`).
4. In Sevawell, sign in with the first account that was made and open your account page. Under "Sign-in codes", paste the key
   and the invite code. It emails you a test code, and turns codes on once you type it back.

`CLARITIA_API_KEY` in `web/.env` works too. That one wins, and hides the setting on the account page. To let somebody else
change the setting, run `python -m web.server.store make-owner EMAIL` the same way as the command below.

If somebody can't get their codes, this moves their account to another email:
`docker compose -f compose.yaml exec sevawell python -m web.server.store change-email OLD NEW`.
To go back to passwords, run `python -m web.server.store codes-off` the same way, empty `CLARITIA_API_KEY` in `web/.env` if it
is there, run `docker compose -f compose.yaml up -d` and then `docker compose -f compose.yaml restart sevawell`, and reset each password as below.

### Calendars

With a Zernio key, people can connect Google Calendar or Outlook, see their visits on the home page, start a note from one, and take
bookings online (Scheduling in the sidebar).

1. In Zernio, make a team that is only for Sevawell, and copy an API key with full access. Check that it is the owner's or an admin's.
2. In Sevawell, open the account page of the first account that was made. Under "Calendar setup", paste the key and the invite code.
   Sevawell tries it right away.

Google's and Microsoft's screens show Zernio's name, and mention editing, because booked visits are added to the calendar. Each
connected calendar counts as one account at Zernio: two are free, and after that it bills by the account.
`SEVAWELL_ZERNIO_DAILY_LIMIT` (5,000 a day) caps our requests. If you change to another Zernio team, people connect their
calendars again.

A booking link is public. Patients give a name and an email, and the clinician's calendar emails them the invitation, with a
private link to move or cancel it. How many visits one person, one address and one page can book in a day is limited.

Anybody with an email can join, so `SEVAWELL_TOTAL_DAILY_LIMIT` caps the AI requests of all accounts
together (300 a day). A spending limit at Anthropic and AssemblyAI is a good second safety net.

**Keep a copy of `/docker/sevawell/web/.env` somewhere else.** Saved notes are encrypted with the
`SEVAWELL_DATA_KEY` in it, and nobody can open them without it. The notes themselves are in the
Docker volume `sevawell_data`.

If somebody loses their phone and their spare codes, this turns their second sign-in step off:
`docker compose -f compose.yaml exec sevawell python -m web.server.store second-step-off EMAIL`. Make sure it is really them first.

### Backups

Once a day the server sends an encrypted copy of everything to storage elsewhere. Any storage that speaks S3 works, such as
Cloudflare R2, Backblaze B2 or AWS (for AWS, skip the address and give the region). Make a private bucket and a key that can only use that bucket, then run `install.sh`
again: it asks for them, makes a backup and reads it back. Copies are kept for 30 days (`SEVAWELL_BACKUP_DAYS`), and the
newest three always stay. Sevawell regularly opens the newest copy itself to check that it works.

The copies are encrypted with a key made from `SEVAWELL_DATA_KEY`, so **without your copy of that key a backup is useless**.

Run these in `/docker/sevawell/web`:

    sudo docker compose exec sevawell python -m web.server.backup list
    sudo docker compose exec sevawell python -m web.server.backup now
    sudo docker compose exec sevawell python -m web.server.backup check

To put a copy back, stop the app first. The database it replaces is kept beside it, and everybody has to sign in again:

    sudo systemctl stop sevawell-update.timer
    sudo docker compose stop sevawell
    sudo docker compose run --rm sevawell python -m web.server.backup restore latest
    sudo docker compose up -d
    sudo systemctl start sevawell-update.timer

On a server that replaces a lost one, do this before anybody makes an account there. An empty server sends no backups, so
`latest` is still the good one. Compare the number of accounts and notes it prints with what you expect. If the new server has
another web address, add the old one: `restore latest app.example.com`.

Practise this on another server once before real patients, and once a quarter after that.

### When something breaks

- `https://app.example.com/statusz` answers 200 when all is well and 503 when somebody should look. It names the problem and
  nothing else. Give this address to an uptime service, which also notices a server that is down. The workflow `web uptime`
  asks it once an hour, which is a slow second choice.
- `SEVAWELL_ALERT_URL` takes a webhook from Slack, Discord or a similar app. The server posts there when the database, the disk,
  the backup, the notes or the transcription has a problem, and again when it is fixed.
- The account page of the first account shows the same, with the time of the last backup.

If somebody forgets their password, set a new one for them:

    cd /docker/sevawell/web && sudo docker compose exec sevawell python -m web.server.store reset-password name@example.com

A shared server is fine for practice sessions. Real patient information needs its own.

## Updates go live by themselves

Every two minutes the server looks at `main`. When there is a new version of the website and its
`web` tests have passed, it builds it and puts it live. If the new version does not start, the old
one comes back. The server fetches from GitHub, so GitHub holds no key to the server.

(This needs one more run of `install.sh` on a server set up before January 2027, which puts the newer updater in place.)
Before it switches, it waits up to ten minutes for recordings that are being written down, and copies the notes to
`/data/before-update`. If that copy fails, the update waits. To go back to the newest of those copies, use `restore local`.

**So merging to `main` changes the live site.** Whoever can push to `main` can change what the app
does, including with sessions people type in, so keep that list short. A push cannot change what the
container may do on the server: after a change to `compose.yaml`, `compose.own-server.yaml` or `Caddyfile`, updates wait until someone runs
`install.sh` by hand.

- Which version is live: `https://app.example.com/healthz`
- What the updater did: `sudo journalctl -u sevawell-update --since today`
- Stop automatic updates: `sudo AUTO=off bash sevawell-install.sh`

People stay signed in through an update. A transcription that takes longer than those ten minutes stops. The recording is still in
their window, and they can choose "Re-transcribe recording".

## Put it on an empty server

With Docker installed and ports 80 and 443 free, this adds Caddy for HTTPS and does the rest as above:

    sudo OWN_SERVER=yes bash sevawell-install.sh

Add `-f compose.yaml -f compose.own-server.yaml` to the `docker compose` commands in this guide. To move here from a shared
server, see [the launch folder](launch/own-server.md).

## Work on it

    pip install -r web/requirements.txt
    (cd web/site && npm ci && npm run build)
    (cd app && npm ci --ignore-scripts && npm run build:web)
    cp -r app/renderer/dist-web/. web/site/dist/
    uvicorn --factory web.server.app:create_app        # http://127.0.0.1:8000
    python -m unittest discover -s web/tests -t .      # needs no keys
    (cd app && npx vitest run web)
    (cd app && npx playwright test -c web/browser)     # the built app in a real browser, with stand-ins for the AI

`requirements.txt` is made from `requirements.in`, with the exact version and checksum of every package:
`uv pip compile --generate-hashes --python-version 3.13 --no-header web/requirements.in -o web/requirements.txt`

`npm run dev` in `web/site` serves the pages with live reload and sends `/api`
to port 8000. The server runs as one process: the daily limits are kept in memory and
reset when it restarts. To try accounts, set `SEVAWELL_DATA_DIR`, `SEVAWELL_DATA_KEY` and `SEVAWELL_PASSCODE`.

## Where data goes

- Audio is held in a temporary file, sent to AssemblyAI, and then deleted there
  with its transcript. If a delete fails, the job id is logged.
- A recording made in the app is never saved on the server. Until it is written down, the browser keeps a copy on the device
  (`app/web/account/safe.js`), encrypted with a key that only a signed-in page gets. It goes once the words are saved, or after
  seven days.
- A signed note can't be changed or deleted by itself (`web/server/signing.py`). Deleting the account removes it.
- Backups hold everything in the database, encrypted. A deleted note stays in them until they expire.
- Live words go from the browser straight to AssemblyAI, with a token that works once.
- Notes, transcripts, templates and chats are saved in the account, encrypted (`web/server/store.py`), and
  never logged. Deleting one removes it. Who opened or changed what is kept in the account's activity.
- A document added to a chat is read on our server by a separate program and then gone. Its text is saved, encrypted, with the chat.
- Zernio holds the sign-in to a connected calendar and passes visit names, times and call links through to us. We keep them in
  memory for up to six hours. Zernio knows people by a random id. Disconnecting, or deleting the account, ends the access.
- A booking (name, email, time and kind of visit) goes through Zernio into the clinician's calendar, and from there to the patient by
  email. We keep it encrypted until about a week after the visit.
- Follow-up emails are drafted by Claude. The clinician sends them from their own email.
- In the studio and the demo, they stay in the browser tab.
- Claude Opus 5.6 needs 30-day retention at Anthropic.

## Before real patients

Client consent, a signed agreement (BAA) with AssemblyAI, Anthropic, Zernio and the host, an
outside security review, and testing by clinicians.

The drafts for this are in [launch](launch/README.md). See [PLAN.md](PLAN.md) for the order we do this in, and for the AI that is built but switched off.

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

## The blog

Posts are files in `web/site/posts/`, listed in `posts/all.mjs`, newest first. The site's build turns them into `/blog/` and
`/blog/NAME/`, and adds them to the sitemap. To add one, copy a post, list it, then draw its cover with
`node web/site/capture/covers.mjs NAME`. Each post says near the top that we make Sevawell, prices carry the date they were
checked, and anything about a tool we haven't used ourselves comes from that company's own pages.

Write posts plainly. Each tool's review opens with what it is ("Heidi is an AI medical scribe that..."), then covers the problem it
addresses, its features, who it suits, its limits and its prices. State problems directly. No stories, jokes, slogans or invented
scenes, and the same standard of criticism for Sevawell as for everyone else.
