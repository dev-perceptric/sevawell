#!/usr/bin/env bash
# Puts Sevawell on a server that already runs Docker and Traefik, or updates it.
#   sudo bash install.sh
# On a server with nothing else on it, Caddy takes the place of Traefik:
#   sudo OWN_SERVER=yes bash install.sh
# Everything goes in /docker/sevawell. Other apps and Traefik are only read.
# Safe to run again: it keeps the settings and asks only for what is missing.
# Afterwards new versions go live by themselves (auto-update.sh). AUTO=off stops that.
set -euo pipefail
umask 022
DIR=${DIR:-/docker/sevawell}
REPO=${REPO:-https://github.com/dev-perceptric/sevawell}
REF=${REF:-main}
TTY=${TTY:-/dev/tty}
say() { echo "sevawell: $*"; }
die() { echo "sevawell: STOPPED: $*" >&2; exit 1; }

# Look first, change nothing.
[ "$(id -u)" = 0 ] || die "run this with sudo"
for tool in docker git curl python3; do command -v $tool >/dev/null || die "$tool is not installed"; done
docker compose version >/dev/null 2>&1 || die "docker compose is not installed"
[ "$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)" -gt 2500 ] || die "less than 2.5 GB of memory is free, and building needs it"
[ "$(df -Pm / | awk 'NR==2{print $4}')" -gt 5000 ] || die "less than 5 GB of disk is free"
if [ -e "$DIR" ] && [ ! -d "$DIR/.git" ]; then die "$DIR exists but is not a copy of Sevawell"; fi

env_file=$DIR/web/.env
get() { [ -f "$env_file" ] && sed -n "s/^$1=//p" "$env_file" | tail -1 || true; }
own=${OWN_SERVER:-$(get OWN_SERVER)}
entry=; resolver=; network=
if [ "$own" != yes ]; then
traefik=$(docker ps --format '{{.ID}} {{.Image}}' | awk 'tolower($2) ~ /(^|\/)traefik(:|@|$)/{print $1; exit}')
[ -n "$traefik" ] || die "no running Traefik was found"
# Copy the names an app here already uses for HTTPS, and find a network Traefik can reach.
found=$(docker inspect $(docker ps -q) | python3 -c '
import json, re, sys
apps = json.load(sys.stdin)
traefik = next(a for a in apps if a["Id"].startswith(sys.argv[1]))
pairs = []
for app in apps:
    labels = {k.lower(): v for k, v in (app["Config"]["Labels"] or {}).items()}
    if labels.get("com.docker.compose.project") == "sevawell": continue
    for key, resolver in labels.items():
        m = re.fullmatch(r"traefik\.http\.routers\.([^.]+)\.tls\.certresolver", key)
        entry = m and labels.get("traefik.http.routers.%s.entrypoints" % m[1], "").split(",")[0]
        if entry: pairs.append((entry, resolver))
if not pairs: sys.exit("no app with a certificate to copy settings from")
entry, resolver = max(set(pairs), key=pairs.count)
network = ""
if traefik["HostConfig"]["NetworkMode"] != "host":
    network = next((n for n in sorted(traefik["NetworkSettings"]["Networks"]) if n != "bridge"), "")
    if not network: sys.exit("Traefik is not on a network Sevawell can join")
print(entry, resolver, network)
' "$traefik") || die "could not read the Traefik settings. Nothing was changed"
read -r entry resolver network <<< "$found"
say "Traefik uses '$entry' and '$resolver'${network:+, on network '$network'}"
fi

domain=${DOMAIN:-$(get SEVAWELL_DOMAIN)}
if [ -z "$domain" ]; then read -rp "Web address for the app, such as app.example.com: " domain < "$TTY"; fi
domain=$(printf %s "$domain" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')
# The landing page goes one level up: app.example.com gives example.com.
site=${SITE:-$(get SEVAWELL_SITE_DOMAIN)}; site=${site:-${domain#*.}}
for name in "$domain" "$site"; do
  [[ "$name" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || die "'$name' is not a web address. Use one such as app.example.com"
done
names=("$domain" "$site" "www.$site")
for name in "${names[@]}"; do
  other=$(docker ps -q | xargs docker inspect -f '{{.Name}} {{json .Config.Labels}}' | grep -vE '^/sevawell' | grep -F "\`$name\`" | cut -d' ' -f1 || true)
  [ -z "$other" ] || die "$name is already used by $other"
done
if [ -z "${SKIP_DNS:-}" ]; then
  here=$(hostname -I | tr ' ' '\n')
  for name in "${names[@]}"; do
    there=$(getent ahostsv4 "$name" | awk '{print $1}' | sort -u || true)
    [ -n "$there" ] || die "$name does not exist yet. At your domain company, add an A record for it with this server's address, then run this again"
    while read -r ip; do grep -qxF "$ip" <<< "$here" || die "$name points to $ip, not to this server. Fix its A record, then run this again"; done <<< "$there"
  done
fi

# From here on, only $DIR, the "sevawell" containers and the update timer change.
exec 9> /run/lock/sevawell.lock
flock 9 # Wait for an automatic update to finish.
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch -q --depth 1 origin "$REF"
  git -C "$DIR" checkout -q --detach FETCH_HEAD || die "files in $DIR were edited by hand"
else
  git clone -q --depth 1 --branch "$REF" "$REPO" "$DIR"
fi
[ -f "$env_file" ] || install -m 600 /dev/null "$env_file"
chmod 600 "$env_file"
put() { # A copy is moved into place, so an interrupted run cannot leave half a file.
  local copy; copy=$(mktemp "$env_file.XXXXXX")
  { grep -v "^$1=" "$env_file" || true; printf '%s=%s\n' "$1" "$2"; } > "$copy"
  mv "$copy" "$env_file"
}
put SEVAWELL_DOMAIN "$domain"; put SEVAWELL_SITE_DOMAIN "$site"
if [ "$own" = yes ]; then put OWN_SERVER yes; else put TRAEFIK_ENTRY "$entry"; put TRAEFIK_RESOLVER "$resolver"; fi
put EDGE_NETWORK "${network:-sevawell-web}"; put EDGE_EXTERNAL "$([ -n "$network" ] && echo true || echo false)"

ask_secret() {
  [ -z "$(get "$1")" ] || return 0
  local value=""; read -rsp "$2 (hidden; Enter to skip): " value < "$TTY" || true; echo >&2
  value=$(printf %s "$value" | tr -d '[:space:]')
  [[ "$value" =~ ^[A-Za-z0-9._~+/=:?\&-]*$ ]] || die "use only letters, numbers and . _ ~ + / = : ? & - . Run this again"
  [ -z "$value" ] || put "$1" "$value"
}
had_key=$(get ANTHROPIC_API_KEY)
random() { python3 -c "import base64, secrets; print(base64.$1(secrets.token_bytes($2)).decode().rstrip('$3'))"; }
# Every saved note is encrypted with this. A new one could not open the old notes, so it is made once.
if [ -z "$(get SEVAWELL_DATA_KEY)" ]; then
  if docker volume inspect sevawell_data >/dev/null 2>&1; then
    die "there are saved notes here, but their key is missing from $env_file. Put your copy of SEVAWELL_DATA_KEY back, then run this again"
  fi
  put SEVAWELL_DATA_KEY "$(random b64encode 32 '')"
fi
ask_secret SEVAWELL_PASSCODE "Invite code, which people need to make an account. If you skip this, one is made for you"
[ -n "$(get SEVAWELL_PASSCODE)" ] || put SEVAWELL_PASSCODE "$(random b32encode 10 =)"
ask_secret ANTHROPIC_API_KEY "Anthropic key, which writes the notes"
ask_secret ASSEMBLYAI_API_KEY "AssemblyAI key, which turns speech into text"
# Without these there are no backups, and no message when something breaks.
ask_secret SEVAWELL_BACKUP_BUCKET "Name of the storage bucket for backups"
if [ -n "$(get SEVAWELL_BACKUP_BUCKET)" ]; then
  ask_secret SEVAWELL_BACKUP_ENDPOINT "Web address of that storage, such as https://ACCOUNT.r2.cloudflarestorage.com. Skip it for AWS"
  [ -n "$(get SEVAWELL_BACKUP_ENDPOINT)" ] || ask_secret SEVAWELL_BACKUP_REGION "Region of the bucket at AWS, such as us-east-1"
  ask_secret SEVAWELL_BACKUP_ID "Access key ID for that storage"
  ask_secret SEVAWELL_BACKUP_SECRET "Secret access key for that storage"
fi
ask_secret SEVAWELL_ALERT_URL "Webhook address that gets a message when something breaks, from Slack, Discord or a similar app"
cd "$DIR/web"
compose=(docker compose -f compose.yaml)
[ "$own" != yes ] || compose+=(-f compose.own-server.yaml)
say "building; this takes a few minutes the first time"
SEVAWELL_VERSION=$(git rev-parse --short=8 HEAD) "${compose[@]}" up -d --build --quiet-pull
for _ in $(seq 30); do
  if "${compose[@]}" exec -T sevawell python -c 'import urllib.request as u; u.urlopen("http://127.0.0.1:8000/healthz")' 2>/dev/null; then ok=1; break; fi
  sleep 1
done
[ -n "${ok:-}" ] || { "${compose[@]}" logs --tail 20 sevawell; die "the app did not start"; }

if [ -n "$(get ANTHROPIC_API_KEY)$(get ASSEMBLYAI_API_KEY)" ]; then
  say "trying the AI keys"
  if results=$("${compose[@]}" exec -T sevawell python -m web.server.check_ai 2>/dev/null); then
    while read -r result name message; do
      [ -n "$result" ] || continue
      say "$message"
      if [ "$result $name" = "ok ANTHROPIC_API_KEY" ]; then notes_work=1; fi
      # Forget a key that was refused, so the next run asks for it again.
      if [ "$result" = refused ]; then put "$name" ""; say "run this again to enter that key again"; fi
    done <<< "$results"
  else
    say "the AI keys could not be tried. The app itself is running"
  fi
fi
if [ -n "$(get SEVAWELL_BACKUP_BUCKET)" ]; then
  say "making a backup and reading it back"
  if "${compose[@]}" exec -T sevawell python -m web.server.backup now; then
    say "backups work. One is made every day"
  else
    say "the backup did not work. Correct the SEVAWELL_BACKUP lines in $env_file, then run this again"
  fi
fi
unit=/etc/systemd/system/sevawell-update
if [ "${AUTO:-on}" = on ] && [ "$REF" = main ] && command -v systemctl >/dev/null; then
  install -m 755 auto-update.sh /usr/local/sbin/sevawell-update
  cat > $unit.service <<UNIT
[Unit]
Description=Put the newest tested version of Sevawell live
Wants=network-online.target
After=network-online.target docker.service
[Service]
Type=oneshot
Environment=DIR=$DIR HOME=/root OWN_SERVER=$own
ExecStart=/usr/local/sbin/sevawell-update
TimeoutStartSec=40min
Nice=10
UNIT
  cat > $unit.timer <<UNIT
[Unit]
Description=Look for a new version of Sevawell
[Timer]
OnBootSec=3min
OnUnitInactiveSec=2min
[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable -q sevawell-update.timer
  systemctl restart sevawell-update.timer
  systemctl start --no-block sevawell-update.service
  say "automatic updates are on. You do not need to run this again for new versions"
elif [ -e $unit.timer ]; then
  systemctl disable -q --now sevawell-update.timer
  say "automatic updates are off"
fi
late=()
for name in "${names[@]}"; do
  ok=
  for _ in $(seq 30); do
    # The second try goes straight to Traefik, in case DNS here is out of date.
    for how in "" "--resolve $name:443:127.0.0.1"; do
      # shellcheck disable=SC2086
      if curl -fsS -m 5 $how -o /dev/null "https://$name/healthz" 2>/dev/null; then ok=1; break 2; fi
    done
    sleep 2
  done
  if [ -n "$ok" ]; then say "live at https://$name"; else late+=("$name"); fi
done
[ ${#late[@]} = 0 ] || say "running, but not answering over HTTPS yet: ${late[*]}. A certificate can take a few minutes. If it still fails, check the log of the web server in front (Traefik or Caddy)"
if [ -n "${notes_work:-}" ] && [ -z "$had_key" ]; then
  read -rp "Test the notes on made-up sessions now? Usually under a dollar (y/N): " answer < "$TTY"
  if [[ "$answer" == [yY]* ]]; then "${compose[@]}" exec -T sevawell python -m web.quality --run --show || true; fi
fi
say "open https://$domain. Until sign-in codes are on, people need this invite code to make an account: $(get SEVAWELL_PASSCODE)"
[ -n "$(get ANTHROPIC_API_KEY)" ] && [ -n "$(get ASSEMBLYAI_API_KEY)" ] || say "an AI key is still missing. Run this again when you have it"
say "important: copy $env_file somewhere safe, away from this server. Without the key in it, nobody can open the saved notes"
