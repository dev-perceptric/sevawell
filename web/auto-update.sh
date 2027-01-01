#!/usr/bin/env bash
# Puts new versions of Sevawell live by themselves. install.sh copies this to
# /usr/local/sbin/sevawell-update and a systemd timer runs it every two minutes.
#
# It fetches from GitHub, so GitHub holds no key to this server. It deploys main only,
# only after the "web" tests passed, and goes back to the old version if the new one does
# not start. It runs a copy, not the file in the repository, and it stops at any change to
# compose.yaml: a push can change what is inside the container, never what the container
# may do to this server, which other apps share.
set -euo pipefail
umask 022
DIR=${DIR:-/docker/sevawell}
API=${API:-https://api.github.com/repos/dev-perceptric/sevawell}
STATE=${STATE:-/var/lib/sevawell}
LOCK=${LOCK:-/run/lock/sevawell.lock}
WAIT=${WAIT:-30}
exec 9> "$LOCK"
flock -n 9 || exit 0 # An install or another update is running.
cd "$DIR"

old=$(git rev-parse HEAD)
new=$(git ls-remote origin refs/heads/main | cut -f1)
[ -n "$new" ] && [ "$new" != "$old" ] || exit 0
mkdir -p "$STATE"
[ "$(cat "$STATE/skip" 2>/dev/null || true)" != "$new" ] || exit 0
short=${new:0:8}
say() { echo "sevawell-update: $*"; }
skip() { echo "$new" > "$STATE/skip"; say "$*"; }

git fetch -q --depth 1 origin "$new"
if git diff --quiet "$old" "$new" -- web app src/__init__.py src/templates.py src/attachments.py LICENSE THIRD_PARTY_NOTICES.md; then
  skip "$short changes nothing on the website"; exit 0
fi
if ! git diff --quiet "$old" "$new" -- web/compose.yaml; then
  skip "$short changes web/compose.yaml. Run install.sh by hand to accept it"; exit 1
fi
tests=$(curl -fsS -m 20 "$API/actions/workflows/web.yml/runs?branch=main&head_sha=$new" | python3 -c '
import json, sys
runs = json.load(sys.stdin)["workflow_runs"]
results = [r["conclusion"] for r in runs if r["head_sha"] == sys.argv[1]]
print("passed" if "success" in results else "waiting" if None in results or not results else "failed")
' "$new")
# A failed run can be restarted, so look again next time.
[ "$tests" = passed ] || exit 0
[ "$(df -Pm / | awk 'NR==2{print $4}')" -gt 5000 ] || { say "less than 5 GB of disk is free, so $short waits"; exit 1; }

compose() { SEVAWELL_VERSION=$(git rev-parse --short=8 HEAD) docker compose -f web/compose.yaml "$@"; }
healthy() {
  local _
  for _ in $(seq "$WAIT"); do
    if compose exec -T sevawell python -c 'import urllib.request as u; u.urlopen("http://127.0.0.1:8000/healthz")' 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}
image() { docker image inspect -f '{{.Id}}' "$1" 2>/dev/null || true; }

older=$(image sevawell-web:previous)
current=$(image sevawell-web:latest)
[ -z "$current" ] || docker tag "$current" sevawell-web:previous
git checkout -q --detach "$new"
say "building $short"
if compose build -q && compose up -d --no-build && healthy; then
  say "$short is live"
  # Keep one version to go back to. Only our own older image is removed.
  if [ -n "$older" ] && [ "$older" != "$current" ]; then docker image rm "$older" >/dev/null 2>&1 || true; fi
  exit 0
fi
skip "$short did not start, so going back to ${old:0:8}"
git checkout -q --detach "$old"
broken=$(image sevawell-web:latest)
if [ -n "$current" ]; then docker tag "$current" sevawell-web:latest; fi
compose up -d --no-build
if [ -n "$current" ] && [ "$broken" != "$current" ]; then docker image rm "$broken" >/dev/null 2>&1 || true; fi
healthy && say "${old:0:8} is running again" || say "${old:0:8} did not start either"
exit 1
