# A server of its own

The shared server also runs other companies' apps, so patient information can't go there.

## Choose one

- From a company that signs the health-data agreement for this exact product and data centre, in the country of our patients
- At least 4 GB of memory, 2 processors and 40 GB of disk. Building a new version needs the memory.
- Ubuntu or Debian with automatic security updates, Docker, and disk encryption if the company offers it
- A firewall that lets in only ports 80 and 443, and SSH from known addresses, with keys and no passwords

## Move

Expect about an hour in which nobody can sign in. Practise it first with a test address: in step 5, write
`restore latest` and then the old web address, such as `app.example.com`.

1. A day before, lower the "TTL" of the three DNS records to five minutes.
2. On the new server, make the folder and bring the settings, so the old notes can be opened there:

       sudo git clone --depth 1 https://github.com/dev-perceptric/sevawell /docker/sevawell
       sudo install -m 600 /path/to/your/copy/of/.env /docker/sevawell/web/.env

3. On the old server, in `/docker/sevawell/web`, stop the updates, make a last backup and stop the app:

       sudo systemctl disable --now sevawell-update.timer
       sudo docker compose exec sevawell python -m web.server.backup now
       sudo docker compose stop

4. Point the three DNS records at the new server.
5. On the new server, remove the lines that start with `TRAEFIK_` and `EDGE_` from `.env`. Then put the backup in place and start:

       cd /docker/sevawell/web
       files="-f compose.yaml -f compose.own-server.yaml"
       sudo docker compose $files build
       sudo docker compose $files run --rm --no-deps sevawell python -m web.server.backup restore latest
       sudo OWN_SERVER=yes bash install.sh

6. Sign in, open an old note, and record a practice visit. Look at "Your server" on the account page.
7. After a week without problems, ask the old company to erase the disk, or delete the `sevawell_data` volume there.

Use new keys for Anthropic and AssemblyAI that belong to the accounts with the signed agreements, never the practice ones.
