# Deploy

Staging runs from `compose.staging.yml` in `~/paperhouse-staging` on the server. On every push to `main`, CI copies the compose file there and runs it with `IMAGE_TAG=sha-<short>`.

One-time server setup (Bendi):
1. Signing keys: on your laptop run `cd apps/api && go run ./cmd/keygen -out /tmp/keys-staging`, copy the two seed files to `~/paperhouse-staging/keys-staging/` with `scp`, delete the local copy, then on the server `sudo chown -R 65532:65532 keys-staging && sudo chmod 0400 keys-staging/*` (uid 65532 is the distroless nonroot user). Never commit them and never regenerate them once records are signed.
2. Create `~/paperhouse-staging/.env.staging.db` with `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`.
3. Create `~/paperhouse-staging/.env.staging.api` from `apps/api/.env.example` with staging values. `DATABASE_URL` uses host `paperhouse-staging-db`. Set `COOKIE_SECURE=true` and `APP_BASE_URL=https://staging-paperhouse.<domain>`.
4. Add the staging block from `Caddyfile.snippet` to the existing Caddy config and reload Caddy. The Caddy container must be on the external `caddy` network.
5. Run `docker login ghcr.io` on the server with a token that can read packages, or make both packages public.
6. GitHub repository secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`. Repository variable: `STAGING_URL` (for example `https://staging-paperhouse.<domain>`).

## Production (T3.6)

Production runs from `compose.production.yml` in `~/paperhouse` on the same server. Pushing a tag `v*` (for example `v1.0.0`) builds images tagged with that name, copies the compose file and `backup/*.sh` to the server and starts the stack. A one-shot `migrate` container runs `api migrate up` before the API starts (`MIGRATE_ON_START` stays `false`).

One-time server setup (Bendi):
1. `mkdir -p ~/paperhouse/backup ~/paperhouse/rclone ~/paperhouse/keys-production`.
2. Signing keys: generate a new pair for production exactly as for staging (step 1 above) into `keys-production/`, then `sudo chown -R 65532:65532 keys-production && sudo chmod 0400 keys-production/*`. Production keys differ from staging keys. Never regenerate them once a portfolio is signed; keep an encrypted copy outside the server (for example in the team password manager) so a restored database still verifies.
3. `.env.production.db` with `POSTGRES_USER`, `POSTGRES_PASSWORD` (long random), `POSTGRES_DB`.
4. `.env.production.api` from `apps/api/.env.example`:
   - `DATABASE_URL=postgres://<user>:<password>@paperhouse-db:5432/<db>?sslmode=disable`
   - `APP_BASE_URL=https://paperhouse.<domain>`, `COOKIE_SECURE=true`
   - `GOOGLE_REDIRECT_URL=https://paperhouse.<domain>/api/v1/auth/google/callback`
   - new random `JWT_SECRET`, `COOKIE_SECRET`, `IP_HASH_SALT` (each `openssl rand -base64 48`), never reused from staging
   - `DEMO_LOGIN_ENABLED`: see "Demo sign-in" below
   - `FEATURE_PASTE_TO_POST`, `FEATURE_CONSENT`, `FEATURE_FUNDING` all `false` until Final Day (FD4 turns them on)
   - `GEMINI_API_KEY` and `GEMINI_MODEL` (needed on Final Day only)
5. `.env.production.compose` with one line: `RCLONE_DEST=<remote>:paperhouse-backups`.
6. Off-site copy: create `rclone/rclone.conf` with `rclone config` on your laptop (for example a Google Drive or S3-compatible remote named `offsite`), copy only that file to the server and `chmod 0600` it. It is a secret: never commit it.
7. Google Cloud console, OAuth client: add `https://paperhouse.<domain>/api/v1/auth/google/callback` and `https://staging-paperhouse.<domain>/api/v1/auth/google/callback` to the authorised redirect URIs, and `https://paperhouse.<domain>` to the authorised JavaScript origins. While the consent screen is in testing mode, add every tester's campus email as a test user.
8. The Caddy block for `paperhouse.<domain>` is already in `Caddyfile.snippet`.
9. GitHub: create the `production` environment (required reviewer: Bendi) and the repository variable `PRODUCTION_URL`.
10. Release: a member pushes the tag from their own machine (`git tag v1.0.0 && git push origin v1.0.0`). Agents never create tags.

### Demo sign-in

PRD F1.8 turns demo personas off in production, and the PRD risk table keeps them on "the demo deployment" for judges. Decide before 15 Dec which URL the judges get:
- judges use production: set `DEMO_LOGIN_ENABLED=true` there and add a line to DESIGN Section 8;
- judges use staging: keep production `false` and put the staging URL in the README demo access section.

### Demo data on a server

The API image also holds the seed tool. It runs the real services, so the demo portfolio is signed with that server's keys:

```bash
cd ~/paperhouse
docker compose -f compose.production.yml run --rm --no-deps --entrypoint /seed api -anchor 2026-12-16
```

Add `-reset` to start over before a demo. `-reset` deletes every user, project and record (signing keys are kept), so never use it once real people use the deployment. Staging is the same with `compose.staging.yml` in `~/paperhouse-staging`.

### Backups

- `backup` dumps the database with `pg_dump -Fc` every night at 02:00 WIB into the `backups` volume, checks the dump with `pg_restore --list`, and keeps 14 days.
- `offsite` copies new dumps to `RCLONE_DEST` at 02:30 WIB and deletes remote dumps older than 30 days. It never deletes a remote file because a local one is gone, so a lost server volume does not wipe the off-site copies.
- Uploaded files (`uploads` volume) and the signing keys are not in the dump. Keys are backed up once (step 2); uploads are CVs and evidence that can be re-uploaded, so they are not copied off-site.
- Run a backup now: `docker compose -f compose.production.yml exec backup sh /scripts/backup.sh now`, then `docker compose -f compose.production.yml exec offsite sh /scripts/offsite.sh now`.

### Restore drill (T3.6 done-when)

```bash
cd ~/paperhouse
docker compose -f compose.production.yml exec backup sh /scripts/restore-drill.sh
```

It restores the newest dump (or the file given as the first argument) into a scratch database `paperhouse_restore_drill`, prints row counts for users, projects, verified entries, snapshots, signing keys and audit events, then drops the scratch database. Write the date and output in `docs/FINAL_DAY.md` under "Restore drill".

To restore from the off-site copy after losing the server: `rclone copy <remote>:paperhouse-backups/<file> ./restore/` on the new server, start only `db`, then `pg_restore --clean --if-exists --no-owner -d <db> <file>` inside the db container, mount the saved `keys-production`, and start the rest.
