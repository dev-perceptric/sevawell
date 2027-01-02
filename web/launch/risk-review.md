# Risk review (draft)

What could go wrong with patient information, what Sevawell does about it, and what is left. Fill in the last two columns, and
go through it again once a year and after every big change.

| What could happen | What Sevawell does today | What is left | Who, by when |
| --- | --- | --- | --- |
| Somebody guesses or steals a password | Limits on tries, sessions that end by themselves, an optional second step, an activity list | Decide whether the second step is required for everybody | |
| A clinician's laptop is stolen or shared | Signs out after 30 minutes; recordings on the device are encrypted with a key that isn't on it | Ask clinicians for a screen lock and disk encryption | |
| Somebody breaks into the server | Notes are encrypted, and the container can write only to its data folder | The key is on the same server, so a break-in can reach both. Needs its own server, updates and an outside test | |
| The key is lost | The installer says to copy it | Keep two copies in two places, and test one | |
| The server or its disk fails | Daily encrypted backups elsewhere, which Sevawell opens to test them | Turn them on. Up to a day of notes can be lost | |
| A bad version goes live | Tests in a real browser first, a copy of the notes before each update, and the old version returns if the new one doesn't start | Limit who can push to `main`, and ask for a second person's review | |
| One clinician sees another's notes | Every request looks only in the signed-in person's own records, with tests for it | Include it in the outside test | |
| The AI writes something wrong | A note says that it is a draft, quotes come from the transcript, and a second AI pass can look for mistakes | The clinician is the only real safeguard. Measure mistakes in the pilot | |
| A signed note is changed | The server refuses it, and later additions are dated | The signature is a typed name. Ask the lawyer if that's enough | |
| A company we rely on leaks or changes its terms | We send as little as we can, and ask for recordings to be deleted | Signed agreements, and a yearly look at each company | |
| A recording stays at AssemblyAI after a failed delete | It is reported as a problem | Somebody deletes it by hand within a day | |
| A patient didn't agree to be recorded | Nothing yet | The consent form, and training for clinicians | |
