# Versity on a shared VPS

Versity runs in its own Docker project (`versity-live`): separate database, files, network,
memory limits and a localhost-only port. Nothing here uses another app's PM2, database or folder.

1. Check the server (read-only): `bash check-vps.sh`. Needs Docker with Compose, about 1.5 GB
   free RAM, 10 GB free disk and a free port (default 3110).
2. Clone into its own folder, for example `~/versity`, then `cd ~/versity/deploy`.
3. `./init-env.sh`, then edit `.env`: set `OWNER_BOOTSTRAP_USERNAME` and a 12+ character
   `OWNER_BOOTSTRAP_PASSWORD`. Change `VERSITY_PORT` if 3110 is taken.
4. `./deploy.sh`
5. In the hosting panel add a **new** site for the API subdomain, enable SSL, and reverse proxy it to
   `http://127.0.0.1:3110`. Allow 20 MB uploads and 180 second timeouts. Do not edit existing sites.
   Deny `/api/docs` there unless it should be public.
6. Sign in once, then empty `OWNER_BOOTSTRAP_PASSWORD` in `.env` and run `./deploy.sh` again.
7. Build the app with `EXPO_PUBLIC_API_URL=https://<api subdomain>/api`.

Update: `git pull && ./deploy.sh` (backs up first). Backup any time: `./backup.sh`; copy the files
off the server. Remove only Versity: `docker compose down` (keeps data; `-v` deletes it).
Never run the seed here unless demo data is wanted.
