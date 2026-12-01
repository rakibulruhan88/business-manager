#!/usr/bin/env bash
# Read-only. Shows whether this VPS has room for Versity beside Afia. Changes nothing.
port=${1:-3110}
echo "== System"; (. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME"); uname -m; nproc
echo "== Memory and swap"; free -h
echo "== Disk"; df -h /
echo "== Docker"; docker --version 2>/dev/null || echo "not installed"; docker compose version 2>/dev/null || echo "compose not installed"
docker ps --format '{{.Names}}  {{.Status}}' 2>/dev/null
echo "== Listening ports"; ss -ltn 2>/dev/null | awk 'NR>1 {print $4}' | sort -u
if ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE ":${port}$"; then echo "PORT $port IS TAKEN: choose another VERSITY_PORT"; else echo "Port $port is free"; fi
echo "== Existing PM2 apps"; pm2 ls 2>/dev/null || echo "pm2 not visible to this user"
