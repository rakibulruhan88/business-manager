#!/usr/bin/env bash
# Creates deploy/.env with fresh random secrets. Never overwrites an existing file.
set -euo pipefail
cd "$(dirname "$0")"
[ ! -e .env ] || { echo "deploy/.env already exists; nothing changed."; exit 1; }
umask 077
sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 48)/" .env.example > .env
echo "Created deploy/.env. Now set OWNER_BOOTSTRAP_USERNAME and OWNER_BOOTSTRAP_PASSWORD in it."
