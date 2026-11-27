# Deploy

Staging runs from `compose.staging.yml` in `~/paperhouse-staging` on the server. On every push to `main`, CI copies the compose file there and runs it with `IMAGE_TAG=sha-<short>`.

One-time server setup (Bendi):
1. Signing keys: on your laptop run `cd apps/api && go run ./cmd/keygen -out /tmp/keys-staging`, copy the two seed files to `~/paperhouse-staging/keys-staging/` with `scp`, delete the local copy, then on the server `sudo chown -R 65532:65532 keys-staging && sudo chmod 0400 keys-staging/*` (uid 65532 is the distroless nonroot user). Never commit them and never regenerate them once records are signed.
2. Create `~/paperhouse-staging/.env.staging.db` with `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`.
3. Create `~/paperhouse-staging/.env.staging.api` from `apps/api/.env.example` with staging values. `DATABASE_URL` uses host `paperhouse-staging-db`. Set `COOKIE_SECURE=true` and `APP_BASE_URL=https://staging-paperhouse.<domain>`.
4. Add the staging block from `Caddyfile.snippet` to the existing Caddy config and reload Caddy. The Caddy container must be on the external `caddy` network.
5. Run `docker login ghcr.io` on the server with a token that can read packages, or make both packages public.
6. GitHub repository secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`. Repository variable: `STAGING_URL` (for example `https://staging-paperhouse.<domain>`).
