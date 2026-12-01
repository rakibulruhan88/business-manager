#!/usr/bin/env bash
# Run on the VPS from the Versity checkout. Touches only the versity-live containers.
set -euo pipefail
cd "$(dirname "$0")"
fail() { echo "Stopped: $1" >&2; exit 1; }
grep -q '"name": "versity-business-management"' ../package.json || fail "this is not the Versity project."
[ -f .env ] || fail "run ./init-env.sh first."
get() { sed -n "s/^$1=//p" .env | tail -1; }
[[ "$(get POSTGRES_PASSWORD)" =~ ^[0-9a-f]{32,}$ ]] || fail "POSTGRES_PASSWORD must be the generated value."
[ "$(get JWT_SECRET | tr -d '\n' | wc -c)" -ge 48 ] || fail "JWT_SECRET must be the generated value."
owner=$(get OWNER_BOOTSTRAP_PASSWORD)
[ -z "$owner" ] || { [ "${#owner}" -ge 12 ] && [ "$owner" != 123456789012 ]; } || fail "use an owner password of 12 or more characters, not the demo one."
first=1; [ -z "$(docker compose ps -q api)" ] || first=0
port=$(get VERSITY_PORT); port=${port:-3110}
if [ "$first" = 1 ]; then
  if ss -ltn | awk '{print $4}' | grep -qE ":${port}$"; then fail "port $port is used by another app. Change VERSITY_PORT."; fi
  if [ -z "$owner" ] || [ -z "$(get OWNER_BOOTSTRAP_USERNAME)" ]; then echo "Note: no owner login is set. That is fine only if users already exist."; fi
fi
docker compose build api
docker compose up -d --wait db
[ "$first" = 1 ] || ./backup.sh
docker compose run --rm -T api npx prisma migrate deploy
docker compose up -d --wait api
curl -fsS "http://127.0.0.1:$port/api/health"; echo
echo "Versity is running on 127.0.0.1:$port."
