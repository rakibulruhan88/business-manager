#!/usr/bin/env bash
# Backs up only the Versity database and uploads.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
dir=${VERSITY_BACKUP_DIR:-$HOME/backups/versity}
mkdir -p "$dir"
base="$dir/versity-$(date +%Y%m%d-%H%M%S)"
docker compose exec -T db pg_dump -U versity -Fc versity_business_management > "$base.dump.partial"
docker compose exec -T db pg_restore --list < "$base.dump.partial" > /dev/null
mv "$base.dump.partial" "$base.dump"
docker compose run --rm --no-deps -T --entrypoint tar api -C /srv/versity-storage -czf - . > "$base-files.tar.gz.partial"
tar -tzf "$base-files.tar.gz.partial" > /dev/null
mv "$base-files.tar.gz.partial" "$base-files.tar.gz"
echo "Backup: $base.dump and $base-files.tar.gz"
