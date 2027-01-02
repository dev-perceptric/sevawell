# Sevawell build plan

Written 28 December 2026. Prices and rules were read from each company's own pages that day.

## Where we are

Built: the website, the app with accounts, recording, live words, transcripts, notes, chat and saved
notes, the demo with a sample clinic, the studio with three sample sessions, and the design system.
The AI has been tested with a stand-in only, until the first real keys are added.

**Rule for every step: made-up sessions only until step 4 is finished.**

## The steps

### 1. Turn on the AI and prove the notes are good

- **You:** create the Anthropic and AssemblyAI accounts, turn off model training at
  AssemblyAI, then run the installer. It now tries each key and says if it works.
- **Me:** run the quality test on 12 made-up sessions and fix what fails. The screen for the note checker is built.
- **A clinician:** read those notes and say what they would change.
- **Done when:** every trap in the quality test is avoided and a clinician would sign the
  notes after small edits.

### 2. Accounts and saved sessions

- Built: personal logins, password reset by the owner, automatic sign-out, and sign-ins that survive an update.
- Built: saved notes, transcripts and chats. Each clinician sees only their own.
- Built: encrypted storage, a record of who opened, changed or deleted what, and real deletion.
- Built: recordings are never saved, and are deleted at AssemblyAI once the transcript is ready.
- Built: a second sign-in step, which each person can turn on.
- Built: daily encrypted backups and a restore command. To do: add the storage, and practise a restore on another server.
- To do: password reset by email. Sign-in codes by email make it unnecessary.
- **Done when:** two test clinicians can work for a week and neither can see the other's sessions.

### 3. The daily tools clinicians expect

- Built: PDF export, their own note formats, and search.
- A page for each client with past sessions and goals.
- Built: notes signed and locked, with later changes added as an addendum.
- **Done when:** a clinician can do a full day of paperwork without leaving Sevawell.

### 4. Ready for real patients

The biggest step. The paperwork can start during step 2, because it involves other companies.

- **Agreements for health data (called a BAA in the US):** Anthropic (in their Console; it
  cannot be undone, so use a separate account for it), AssemblyAI (in their dashboard) and
  the hosting company.
- **A server of our own.** The shared server runs other companies' apps, so it cannot hold
  patient data. OVH's US health-data audit covers its US data centres only.
- **A lawyer** writes the privacy policy, the terms, the patient consent form and the
  agreement clinicians sign with us. Rules on recording people differ by place.
- **An outside security company** tries to break in, and we fix what they find.
- A written risk review and a plan for what happens after a data leak. Drafts are in [launch](launch/README.md).
- **Then a pilot:** 3 to 5 clinicians, with their patients' consent, and weekly calls.
- **Done when:** the lawyer and the security company have both said yes in writing.

### 5. More AI

Built in the order the pilot asks for. My guess at that order:

- Built: questions across past sessions, and live words while recording.
- Recording both sides of a video call, for remote therapy.

### 6. Sell it

- Prices, card payments and a free trial.
- Teams, so a clinic can manage its clinicians.
- Help pages and support.
- Connections to the record systems the first customers already use.

## The AIs

| Job | AI | State | Cost, my estimate |
| --- | --- | --- | --- |
| Speech to text, with speakers | AssemblyAI 3.7, medical mode | Built, needs a key | $0.29 for 45 minutes |
| Write the note | Claude Opus 5.6 | Built, needs a key | About $0.10 a note |
| Check the note against the session | Claude Opus 5.6 | Built, needs a key | About $0.10 a note |
| Answer questions, with real quotes | Claude Opus 5.6 | Built, needs a key | About $0.40 for 10 sessions |
| Live transcript | AssemblyAI 3.7 Realtime, medical mode | Built, needs a key | $0.43 for 45 minutes |

A 45-minute session costs about $0.40 today, or $0.50 with the checker. "Ready" means it is
built and tested with a stand-in. None of it has met the real AI yet.

**Not adding:** voice recognition of people (voiceprints have strict laws), billing code
suggestions (a wrong code is a legal risk, and the US codes need a licence), and anything
that suggests a diagnosis.

**Later, once people pay:** a second speech company as a backup.

Two rules for every AI we add:

- Use only features that the company's health-data agreement covers. At Anthropic that rules
  out beta features, file storage and batches, among others.
- Opus 5.6 needs Anthropic to keep the data for 30 days. If a clinic will not accept that,
  `SEVAWELL_CLAUDE_MODEL=claude-opus-5-5` can run with nothing kept, if Anthropic agrees to it.

## Decide before step 4

**Which country's patients come first?** This plan assumes the US. Another country changes
the agreements, the server's location and the lawyer. Steps 1 to 3 stay the same.

## For developers

- Settings: `web/.env.example`. `SEVAWELL_EXTRAS=check,ask,live` switches on the later AIs.
- Try the keys: `python -m web.server.check_ai`
- Quality test: `python -m web.quality --run --show`. The cases are in `web/quality/cases.json`.

## Sources

[Anthropic: data and health rules](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) ·
[AssemblyAI: prices](https://www.assemblyai.com/pricing) ·
[AssemblyAI: data and training](https://www.assemblyai.com/docs/data-retention-and-model-training) ·
[OVH: US health data](https://us.ovhcloud.com/compliance/hipaa-hitech/)
