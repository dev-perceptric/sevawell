# If patient information leaks (draft)

For a break-in, a lost device, a note sent to the wrong person, or a company that tells us about a leak of its own. Act on a
suspicion. Waiting for proof costs time that the law counts.

| Job | Name | Phone |
| --- | --- | --- |
| Leads and decides | | |
| Stops the leak | | |
| Lawyer | | |
| Insurance | | |
| Tells clinicians | | |

## The first hour

1. Write down the time, who noticed it and what they saw. Keep adding to that list.
2. Stop it from getting worse.
   - One account: reset its password, or remove its sign-in codes, which signs it out everywhere.
   - A company's key: make a new one there, put it in `web/.env`, run `install.sh`, then delete the old one.
   - The server: take it offline with `docker compose stop`. Don't delete or rebuild anything.
3. Call the person who leads, then the lawyer.

## The first day

1. Keep the evidence: a copy of the disk, the activity lists of the accounts, and the logs of the server, GitHub and the companies.
2. Find out whose information it was, what it was, who saw it, and whether it was encrypted. If the key leaked too, it counts as
   not encrypted.
3. Tell the clinicians concerned what we know. Their agreement with us says how soon.

## After that

1. The lawyer decides who must be told and by when. In the US, the federal rule is without unreasonable delay and within 60 days
   at the latest, some states are faster, and our agreements can be stricter than both.
2. Tell people in plain words what happened, what was in it, what we did, and what they can do.
3. Fix the cause before the service goes back on, and have somebody else check the fix.
4. Within two weeks, write down what happened and change the risk review.

Practise this once before the pilot, with a made-up case: "A clinician's laptop was stolen while they were signed in."
