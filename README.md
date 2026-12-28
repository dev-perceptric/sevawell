# Sevawell

Private AI note taking for clinicians. Sevawell records or imports a session, transcribes it on
your computer, and drafts a clinical note for you to check and sign.

Sevawell is based on [StenoAI](https://github.com/stenolabs/stenoai), used under the MIT licence.
Keep `LICENSE` and `THIRD_PARTY_NOTICES.md` in every copy you distribute.

> **Not ready for real patient information.** This is an early version. It has had no HIPAA,
> security or clinical review. Use made-up sessions only until that is done.

## Web version

`web/` holds the website, a browser demo and the server for them. See [web/README.md](web/README.md).

## Clinical notes

| Template | For |
| --- | --- |
| Speech Therapy Session (SOAP), the default | A therapy session: targets, cueing, accuracy, plan |
| Speech Therapy Evaluation | An assessment and its findings |
| Speech Therapy Progress Report | Progress against each goal |
| Clinical Visit (SOAP) | Any other visit |
| Home Practice Handout | A plain-language sheet for families |

Each template tells the AI not to invent scores, diagnoses or codes, and to write "Not documented"
where nothing was said. The app adds a reminder to check the draft at the end of each one. An AI can
still get things wrong, so a clinician must review every note. The templates are in `src/templates.py`, and users can
edit them in the app under Cookbooks.

## What differs from StenoAI

- No analytics are sent. StenoAI's analytics key is removed.
- It never updates itself from StenoAI's releases.
- Notes are stored in a separate `sevawell` folder, so it can sit beside an installed StenoAI.
- StenoAI's Google and Outlook sign-in credentials are removed, so calendar connection is off.
- Audio, transcripts and notes stay on the computer by default. Settings still lets a user choose a
  cloud AI provider or connect other apps, and that sends session content to that company.

`app/sevawell-isolation.test.js` checks the first four, so an upstream merge cannot quietly undo them.

## Before release

- [ ] HIPAA and security review, including encryption of stored notes, access control and audit logs
- [ ] Decide whether to remove cloud AI, connected apps and the organisation sign-in
- [ ] Clinicians review the templates against real note requirements
- [ ] Replace the StenoAI dragonfly icons and pictures (`app/build`, `app/assets`, `brand`)
- [ ] Replace the help links, which still open StenoAI's documentation, and the `website` and `docs` folders
- [ ] Point the Connect page's agent skill at this repository; it still installs StenoAI's, which looks in
      StenoAI's folder
- [ ] Register Google and Microsoft sign-in apps, if calendars are wanted
- [ ] Apple and Windows code signing, and an update feed

## Run it

See `CONTRIBUTING.md` for the full setup. The interface alone, with sample data and no AI:

```bash
cd app && npm ci && npm run build:renderer
```

```bash
cd app && STENOAI_E2E=1 STENOAI_E2E_MOCK_IPC=1 npx electron .
```

## Getting StenoAI's improvements

```bash
git remote add upstream https://github.com/stenolabs/stenoai.git
```

```bash
git fetch upstream && git merge upstream/main
```
