# Before real patients

Drafts to start from, not legal advice. They assume the US, and another country changes the agreements, the lawyer and
where the server stands. **Until every box here is ticked, Sevawell is for practice visits only.**

## Agreements

In the US each company that handles patient information signs a business associate agreement (BAA) with us. Everything
Sevawell sends each company is listed in [the web guide](../README.md#where-data-goes).

- [ ] **Anthropic**, which writes the notes. Ask which features its agreement covers. Sevawell uses plain messages, and the
  default model needs Anthropic to keep the text for 30 days.
- [ ] **AssemblyAI**, which hears the recordings. Ask that live transcription is covered too, and turn off model training.
- [ ] **The hosting company**, for the exact kind of server and the data centre we use.
- [ ] **The backup storage.** What it holds is encrypted with a key it doesn't have, but it still needs an agreement.
- [ ] **Zernio**, if calendars are on. Without an agreement, don't enter its key: calendars and online booking then stay off.
- [ ] **Claritia**, if it emails sign-in codes. Ask the lawyer whether a clinician's email alone needs one.
- [ ] **The uptime and alert services** get no patient information. Check that this is still true when one changes.

## Lawyer

- [ ] Privacy policy and terms, in place of the practice versions at `/privacy/` and `/terms/`, with a contact address
- [ ] The agreement clinicians sign with us, as their business associate
- [ ] A consent form for patients, and the rules on recording people in each place where we have clinicians
- [ ] How long signed notes must be kept, and what happens to them when an account is deleted. Today they go with it.
- [ ] Whether typing a name counts as a signature for the notes our clinicians write

## Technology

- [ ] A server of its own: [own-server.md](own-server.md)
- [ ] Daily backups on, and one restored on another server by somebody who followed the guide
- [ ] An uptime service on `/statusz`, and alerts that reach a person outside office hours
- [ ] The second sign-in step on for everybody who works on Sevawell, at GitHub and the other companies too
- [ ] An outside security test, with everything serious it finds fixed and tested again
- [ ] The quality test run on the real AI, and its notes read by a clinician from each field we offer
- [ ] The words "Not ready for patient visits yet" removed, as the very last step

## People

- [ ] [Risk review](risk-review.md) filled in, dated and agreed
- [ ] [Data leak plan](data-leak-plan.md) filled in and practised once
- [ ] [Pilot plan](pilot.md) agreed with the first clinicians
