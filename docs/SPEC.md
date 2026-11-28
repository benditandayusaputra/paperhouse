# PaperHouse: Technical Specification

| Field | Value |
|---|---|
| Document status | v1.0, 27 Nov 2026 |
| Reads with | [PRD.md](PRD.md) (requirements F1 to F12), [DESIGN.md](DESIGN.md) (UI), [PLAN.md](PLAN.md) (tasks), [schema.sql](schema.sql) (reference DDL), [../api/openapi.yaml](../api/openapi.yaml) (API contract) |

This document says **how** PaperHouse is built. Requirement IDs (F1.2, F5.7, ...) point to PRD.md. Every rule written with **must** is checked in review and, where possible, by a test.

Source-of-truth order when documents disagree: `api/openapi.yaml` for request and response shapes, `docs/schema.sql` for the data model, this file for behaviour, DESIGN.md for look and copy. Fix the disagreement in the same pull request that finds it.

---

## 1. Principles

1. **The API decides.** Every permission and every business rule is enforced in the Go API. The web app only mirrors rules for better UX.
2. **Contract first.** Change `api/openapi.yaml` before changing a handler or a screen that depends on it.
3. **Nothing verified is edited in place.** Agreements and log entries are versioned; signed content is never mutated.
4. **Hybrid signatures.** Ed25519 and ML-DSA-65 sign the same bytes; a record is valid only if both verify.
5. **Privacy by default.** Store the minimum, show the minimum, log the minimum. No personal data in URLs or logs.
6. **Synthetic data in every demo.**
7. **Final Day work stays for Final Day.** F7, F8 and F9 are designed and specified here but are not implemented before 16 Dec 2026. Their tables exist only in separate migrations created on Final Day.

## 2. Architecture

```
                         Internet (HTTPS)
                               |
                 +-------------v--------------+
                 |  Caddy (existing container) |  TLS, HTTP/2, gzip/zstd
                 |  paperhouse.<domain>        |
                 +------+---------------+-----+
                        |               |
            /api/*      |               |  everything else
                 +------v-----+   +-----v------------+
                 | api (Go)   |   | web (Next.js)    |
                 | Fiber v3   |   | App Router, SSR  |
                 | :8080      |   | for public pages |
                 +--+---+--+--+   | :3000            |
                    |   |  |      +-----+------------+
                    |   |  |            | server-side fetch to http://api:8080
                    |   |  +------------+ (public pages only)
                    |   |
          private   |   +--> /data/uploads (volume)      +--> Google OIDC
          network   |   +--> /run/secrets/keys (ro)      +--> Gemini API (F7, FD)
             +------v------+
             | PostgreSQL  |  no public port
             +-------------+
```

Request flow:
1. Browser requests `https://paperhouse.<domain>/...`. Caddy terminates TLS.
2. Paths starting with `/api/` go to the API container; all other paths go to the web container.
3. The browser calls the API directly on the same origin, so cookies are first-party and no CORS is needed.
4. Public pages (`/`, `/projects/[slug]`, `/p/[slug]`, `/verify/[slug]`) are server-rendered by Next.js, which fetches from `API_INTERNAL_URL` (http://api:8080) on the private network.
5. Signed-in app pages (`/student/*`, `/owner/*`, `/admin/*`, `/profile`, `/onboarding`) are client-rendered and call `/api/v1/*` from the browser with TanStack Query.

Environments:

| Name | URL | Data | Demo sign-in | Deploy trigger |
|---|---|---|---|---|
| local | http://localhost:3000 (web), :8080 (api) | seed | on | manual |
| staging | https://staging-paperhouse.<domain> | seed, reset on deploy if `SEED_RESET=true` | on | push to `main` |
| production (judging) | https://paperhouse.<domain> | seed (synthetic only) | on during judging | tag `v*` |

## 3. Repository layout

Monorepo managed by pnpm workspaces (web) and a Go module (api).

```
paperhouse/
  AGENTS.md                 rules for every AI agent (read first)
  CLAUDE.md, GEMINI.md      pointers to AGENTS.md
  README.md                 setup, demo access, AI disclosure, contributions
  Makefile                  dev shortcuts (Section 18.5)
  docker-compose.yml        local stack (db, api, web)
  deploy/
    compose.staging.yml
    compose.production.yml
    Caddyfile.snippet
    backup/                 pg_dump job
  .githooks/commit-msg      rejects AI attribution trailers
  .github/workflows/        ci.yml, deploy-staging.yml, deploy-production.yml, commit-hygiene.yml
  .claude/settings.json     Claude Code: no attribution, no git commit or push
  api/
    openapi.yaml            THE contract
  apps/
    api/                    Go module github.com/benditandayusaputra/paperhouse/apps/api
      cmd/api/main.go
      cmd/keygen/main.go
      cmd/seed/main.go
      internal/config/
      internal/domain/            entities, value objects, domain errors, state machines (no imports of infra)
      internal/usecase/<module>/  application services and port interfaces
      internal/repository/postgres/  pgx implementations of ports
      internal/delivery/http/
        router.go
        middleware/               auth, csrf, ratelimit, requestid, recover, logging, roles
        handler/<module>.go
        dto/                      request and response structs (json camelCase)
      internal/platform/
        canonical/                RFC 8785 JSON canonicalisation
        signer/                   hybrid Ed25519 + ML-DSA-65
        oidc/                     Google OIDC client
        token/                    JWT access tokens, refresh token hashing
        storage/                  upload storage on disk
        qr/                       PNG and SVG QR generation
        gemini/                   F7 client (Final Day)
        clock/                    injectable clock, WIB helpers
      migrations/                 golang-migrate files 000001_init.up.sql ...
      testdata/
    web/                    Next.js app
      src/app/                    routes (Section 5.1)
      src/components/ui/          design-system primitives (DESIGN.md Section 4)
      src/components/layout/      Sidebar, TopBar, TabBar, PubBar
      src/components/domain/      NeedCard, RecordCard, VerificationSeal, AgreementDoc, ...
      src/features/<module>/      hooks, forms, schemas (zod) per feature
      src/lib/api/                generated types + openapi-fetch client
      src/lib/format.ts           dates, WIB, rupiah, hours
      src/mocks/                  MSW handlers and fixtures
      src/styles/globals.css      Tailwind v4 @theme tokens
      e2e/                        Playwright tests
  docs/
    PRD.md, SPEC.md, DESIGN.md, PLAN.md, schema.sql
  design/
    README.md
    claude-design/project/*.dc.html   source of truth for the UI
```

## 4. Technology choices

Pin exact versions in `go.mod`, `pnpm-lock.yaml` and Docker image tags when bootstrapping. Do not upgrade a major version before 16 Dec 2026.

| Layer | Choice | Notes |
|---|---|---|
| Web framework | Next.js (latest stable, App Router), React, TypeScript strict | `output: "standalone"` for Docker |
| Styling | Tailwind CSS v4 with tokens in `@theme` | No other CSS framework |
| UI primitives | Radix UI primitives, components written in the shadcn/ui style (copied into `src/components/ui`, restyled to DESIGN.md) | `class-variance-authority`, `clsx`, `tailwind-merge` |
| Icons | `lucide-react`, stroke width 1.75 | 20 px in UI, 16 px in chips |
| Fonts | Google Sans (fallback Inter), Google Sans Code for hashes and IDs | `next/font` if available, else `@fontsource/google-sans` self-hosted |
| Forms | `react-hook-form` + `zod` | Same limits as the API |
| Data | `@tanstack/react-query` + `openapi-fetch`; types from `openapi-typescript` | Generated into `src/lib/api/schema.d.ts` |
| Mocks | MSW, enabled with `NEXT_PUBLIC_API_MOCK=1` | Fixtures match seed data |
| QR (client display) | Image served by the API | No client QR library |
| Web tests | Vitest + Testing Library; Playwright for end to end | |
| API language | Go 1.27 | Needed for `crypto/mldsa` |
| HTTP | Fiber v3 | |
| DB driver | pgx v5 (pgxpool), hand-written parameterised SQL in repositories | No ORM, no string-built SQL |
| Migrations | golang-migrate | Versioned, up and down |
| Validation | go-playground/validator v10 + domain checks | |
| Auth | `github.com/coreos/go-oidc/v3` + `golang.org/x/oauth2`, `github.com/golang-jwt/jwt/v5` | |
| Crypto | `crypto/ed25519`, `crypto/mldsa`, `crypto/sha256`, `crypto/rand` from the standard library | Check the exact `crypto/mldsa` API with `go doc crypto/mldsa` before coding; never hand-roll crypto |
| QR (server) | `github.com/skip2/go-qrcode` (PNG); SVG rendered from its bitmap | |
| IDs | UUID v7 (`github.com/google/uuid`) | |
| Gemini (FD) | Google Gen AI Go SDK (`google.golang.org/genai`) | Model from `GEMINI_MODEL` |
| Logging | `log/slog`, JSON in staging and production | |
| Database | PostgreSQL 17 (`postgres:17-alpine`) | Extensions: `citext`, `pgcrypto` |
| Proxy | Caddy (already running on the server) | |
| CI/CD | GitHub Actions, images in GHCR | |
| Runtime | Node.js 24 LTS, pnpm | |

## 5. Web application

### 5.1 Routes

Screen codes refer to DESIGN.md Section 6. "Auth" column: `public`, `any` (signed in), `student`, `owner`, `admin`.

| Route | Screen | Auth | Rendering | Notes |
|---|---|---|---|---|
| `/` | A1 Landing | public | server | |
| `/signin` | B1 Sign in | public | server | Demo personas when `demoLogin` is on |
| `/signin/not-allowed` | B2 Domain not allowed | public | client | Reads `GET /auth/blocked` |
| `/onboarding` | B3 steps 1 to 3 | any, not onboarded | client | `?step=1..3` |
| `/projects/[slug]` | A2 public project | public | server | Signed-in students are redirected to `/student/projects/[slug]` |
| `/p/[slug]` | A3 public portfolio | public | server | `noindex` |
| `/p/[slug]/print` | A3 print | public | server | A4 paper, print CSS |
| `/verify` | Verify landing (not in design) | public | client | Paste a link; built from A4 components |
| `/verify/[slug]` | A4 valid, A5 changed or revoked | public | server | `noindex`, `Cache-Control: no-store` |
| `/student` | C1 Home | student | client | |
| `/student/explore` | C2 Explore (+ G2 states) | student | client | Filters in query string |
| `/student/projects/[slug]` | C3 Project detail | student | client | `?apply=<needId>` opens C4 sheet |
| `/student/applications` | C5 My applications | student | client | `?tab=all|active|closed` |
| `/student/agreements` | list (not in design) | student | client | Simple list linking to detail |
| `/student/agreements/[id]` | C6 Agreement review | student | client | |
| `/student/logbook` | C7 Logbook (+ G2 states) | student | client | `?agreement=<id>&entry=<id>` |
| `/student/portfolio` | C8 Portfolio manager | student | client | Revoke confirm is a dialog |
| `/owner` | D1 Owner home | owner | client | |
| `/owner/projects` | D2 My projects | owner | client | `?view=table|cards&status=` |
| `/owner/projects/new` | D3 step 1 | owner | client | |
| `/owner/projects/[id]/edit` | D3 steps 1 to 3 | owner | client | `?step=1..3` |
| `/owner/projects/[id]/paste` | E1 Paste to post | owner | client | **FD**, behind `features.pasteToPost` |
| `/owner/applicants` | D4 Applicants | owner | client | `?need=<id>&app=<id>` |
| `/owner/agreements` | list (not in design) | owner | client | |
| `/owner/agreements/[id]` | D5 Agreement builder | owner | client | |
| `/owner/verify` | D6 Verify queue (+ G2 states) | owner | client | Keyboard shortcuts |
| `/owner/sessions` | E2 owner | owner | client | **FD**, behind `features.consent` |
| `/owner/funding` | E3 Funding goals | owner | client | **FD**, behind `features.funding` |
| `/consent/[sessionSlug]` | E2 consent page | public | client | **FD** |
| `/consent/receipt/[token]` | E2 agreed or withdrawn | public | client | **FD**, private link |
| `/projects/[slug]/pledge/[goalId]` | E3 pledge sheet | public | client | **FD**, sheet over A2 |
| `/profile` | C9 Profile and settings | any | client | Shared by all roles |
| `/notifications` | G1 mobile | any | client | Desktop uses the top bar dropdown |
| `/admin` | redirect to `/admin/domains` | admin | | |
| `/admin/domains` | F1 Campus domains | admin | client | Remove confirm dialog |
| `/admin/users` | Users (not in design) | admin | client | Table built from D2 table styles |
| `/admin/audit` | F2 Audit log | admin | client | |
| `/403` | G3 permission | any | server | |
| not found | G3 404 | public | server | `app/not-found.tsx` |

### 5.2 Layouts
- `app/(public)/layout.tsx`: PubBar, footer "Demo uses synthetic data".
- `app/(app)/layout.tsx`: client guard using `useMe()`. Shows a skeleton until `/me` resolves. Redirects to `/signin` on 401, to `/onboarding` if `onboardedAt` is null, to `/403` if the route role is missing. Renders Sidebar (desktop, 248 px) or TabBar (mobile), and TopBar.
- The role segment (`student`, `owner`, `admin`) selects the sidebar items from DESIGN.md Section 5. The "Viewing as" switch calls `PATCH /me/view` and navigates to `/student` or `/owner`.

### 5.3 Request interception
A Next.js request interceptor (`proxy.ts` on Next.js 16 and later, `middleware.ts` on older versions) only does UX redirects: if a protected path is requested and neither `ph_at` nor `ph_rt` cookie exists, redirect to `/signin?returnTo=<path>`. It never decides permissions.

### 5.4 API client
- `pnpm --filter web gen:api` runs `openapi-typescript ../../api/openapi.yaml -o src/lib/api/schema.d.ts`.
- `src/lib/api/client.ts` creates an `openapi-fetch` client with `baseUrl: "/api/v1"` and `credentials: "include"`.
- A middleware on the client adds `X-CSRF-Token` (value of the `ph_csrf` cookie) to every non-GET request.
- On `401` with error code `token_expired`, the client calls `POST /auth/refresh` once and retries the request once. A second 401 sends the user to `/signin`.
- Query keys: `["me"]`, `["needs", filters]`, `["project", slug]`, `["applications", scope]`, `["agreement", id]`, `["entries", agreementId]`, `["verifyQueue"]`, `["portfolio"]`, `["notifications"]`. Mutations invalidate the keys they affect.

### 5.5 Forms and validation
- One zod schema per form in `src/features/<module>/schema.ts`, with the same limits as Appendix D. Error messages copy the design (for example "Enter between 1 and 40 hours").
- Field errors returned by the API (`error.fields`) are mapped onto the form with `setError`.
- Every input has a visible label; errors show text plus an icon.

### 5.6 Formatting (src/lib/format.ts)
- Dates: `28 Oct 2026` (`d MMM yyyy`, English). Date ranges: `1 Sep to 27 Oct 2026`; same month: `15 to 21 Sep`.
- Times: `16:42 WIB` in `Asia/Jakarta`.
- Money: `Rp2.700.000` (no space, dot thousands separator, no decimals).
- Hours: minutes from the API rendered as `6 h` or `5.5 h`; weekly hours as `6 h/week`.
- Hashes: first 4 and last 4 hex characters, `a3f9...c21e`, in Google Sans Code.

### 5.7 Mock mode
With `NEXT_PUBLIC_API_MOCK=1`, MSW intercepts `/api/v1/*` using `src/mocks/handlers.ts`. Fixtures mirror the seed personas and the copy in the design, so screens can be built before the endpoint exists. Mock mode is never enabled in staging or production builds.

## 6. API conventions

- Base path `/api/v1`. JSON only, UTF-8. Field names in **camelCase**.
- IDs: UUID v7 strings. Human codes: `PH-AGR-0012`, `PH-REC-0007`, `INF-08`.
- Dates: `YYYY-MM-DD`. Timestamps: RFC 3339 in UTC (`2026-10-28T09:42:00Z`). The web converts to WIB.
- Money: integer rupiah. Durations of work: integer **minutes** (`minutes: 360`). Weekly hours in agreements and needs: integer `hoursPerWeek`.
- Lists: `?page=1&pageSize=20` (max 100) returning `{ "data": [...], "meta": { "page", "pageSize", "total" } }`. Single objects: `{ "data": {...} }`.
- Errors: HTTP status plus
  ```json
  { "error": { "code": "validation_failed", "message": "Check the highlighted fields.", "fields": { "motivation": "Enter 30 to 500 characters." }, "requestId": "01JD..." } }
  ```
  Codes are listed in Appendix B. Messages are user-facing English sentences.
- Every response carries `X-Request-Id`. Logs include it.
- Idempotency: state-changing endpoints that create records accept an optional `Idempotency-Key` header (UUID); the API stores the key with the response for 24 hours per user.
- Time: all business dates are computed in `Asia/Jakarta` with an injectable clock (`platform/clock`), so tests can freeze time.

### 6.1 Go layering rules
- `domain` has no imports from `usecase`, `repository`, `delivery` or `platform`. It holds entities, enums, state transition functions and domain errors.
- `usecase` holds services. Each service depends on interfaces (ports) defined in its own package. Services own transactions through a `TxManager` port.
- `repository/postgres` implements the ports with pgx. SQL lives in Go string constants with `$1` placeholders. Never concatenate user input into SQL. List filters use a fixed whitelist of columns and sort keys.
- `delivery/http` parses requests into DTOs, validates shape, calls one service method, and maps domain errors to HTTP errors in one place (`handler/errors.go`).
- Every handler test uses a real Postgres (see Section 17).

## 7. Authentication and sessions (F1)

### 7.1 Google OIDC flow
1. `GET /api/v1/auth/google/start?returnTo=/student` creates `state` and a PKCE `code_verifier`, stores both with `returnTo` in a 10-minute HTTP-only cookie `ph_oauth` (HMAC-signed), and redirects to Google with scopes `openid email profile` and `prompt=select_account`.
2. `GET /api/v1/auth/google/callback?code&state` checks `state`, exchanges the code with the verifier, verifies the ID token (issuer, audience, expiry, nonce), and requires `email_verified = true`.
3. The domain is the part after `@`, lower-cased. If it is **not** in `campus_domains`:
   - increment `blocked_signins(domain, day)`;
   - set a 5-minute HTTP-only cookie `ph_blocked` holding a signed token with the email (never stored in the database);
   - redirect to `/signin/not-allowed`.
4. If allowed: find the user by `google_sub`, or create one (name from the ID token, email, domain). Create a session (Section 7.2), set cookies, write audit event `sign_in`, and redirect to `/onboarding` if not onboarded, else to `returnTo` (validated to be a same-site relative path) or the home of the last view.
5. `GET /api/v1/auth/blocked` returns `{ email, domain, allowedDomains[] }` from `ph_blocked` and clears the cookie.

Google Cloud setup (once, by Bendi): OAuth consent screen "External", app name PaperHouse, scopes `openid email profile`; Web client with authorised redirect URIs `http://localhost:8080/api/v1/auth/google/callback`, `https://staging-paperhouse.<domain>/api/v1/auth/google/callback`, `https://paperhouse.<domain>/api/v1/auth/google/callback`.

### 7.2 Tokens and cookies

| Cookie | Content | Lifetime | Flags |
|---|---|---|---|
| `ph_at` | JWT access token (HS256, `JWT_SECRET`), claims `sub`, `sid`, `caps` (`["student","owner","admin"]` subset), `iat`, `exp` | 15 minutes | HttpOnly, Secure (not on local), SameSite=Lax, Path=/ |
| `ph_rt` | Random 32-byte refresh token, base64url | 14 days, sliding | HttpOnly, Secure, SameSite=Lax, Path=/api/v1/auth |
| `ph_csrf` | Random 16-byte token | session | Secure, SameSite=Lax, Path=/, **readable by JS** |

- Refresh tokens are stored as SHA-256 hashes in `sessions`. Each refresh rotates the token (`replaced_by`). Presenting a rotated token revokes the whole family (`family_id`) and answers 401 `session_revoked`.
- The API re-reads the user row on refresh, so capability changes apply within 15 minutes; admin endpoints additionally re-check `is_admin` from the database on every call.
- `POST /auth/logout` revokes the current session; `POST /auth/logout-all` revokes every session of the user (F1.6).

### 7.3 CSRF
Every `POST`, `PUT`, `PATCH`, `DELETE` must carry `X-CSRF-Token` equal to the `ph_csrf` cookie (double submit). The API sets `ph_csrf` on any response when it is missing. Requests failing the check get 403 `csrf_failed`. The OIDC callback is a GET and is protected by `state`.

### 7.4 Demo sign-in (F1.8)
- Enabled only when `DEMO_LOGIN_ENABLED=true`. `GET /api/v1/config` exposes `demoLogin: true|false`.
- `POST /api/v1/auth/demo` with `{ "persona": "student" | "owner" | "admin" | "both" }` signs in as the seeded user (`nadia.putri@student.demo.ac.id`, `rina.kartika@demo.ac.id`, `yusuf.hakim@demo.ac.id`, and `fajar.pratama@student.demo.ac.id` for both).
- Demo sessions behave exactly like Google sessions. The audit log records `sign_in` with `meta.method = "demo"`.
- B1 shows these as buttons labelled "Demo account: student", "Demo account: owner", "Demo account: admin" under a "Prototype" divider.

### 7.5 Authorisation
Middleware chain for protected routes: `requestId -> recover -> logger -> csrf -> auth (parse ph_at) -> requireCap(cap)`. Resource ownership is checked inside services (for example `project.OwnerID == actor.ID`) and returns `forbidden`. See the matrix in Section 12.

## 8. Domain rules

### 8.1 Users and capabilities
- Capabilities: `isStudent`, `isOwner`, `isAdmin`. Onboarding step 1 sets `isStudent`/`isOwner` (Both sets both). Admin is granted by seed or by an admin (`PATCH /admin/users/{id}`, P2).
- `lastView` (`student` | `owner`) remembers the sidebar switch.
- Profile limits: name 2 to 80 characters, title (owner job title such as "Lecturer in Information Systems") up to 80, program from `GET /reference/programs` (free text allowed, up to 80), semester 1 to 14, faculty up to 80, bio up to 280, skills up to 12 (each 2 to 40 characters).
- Privacy: `portfolioMode` (`share` = public only through a link the student creates, default; `never` = links cannot be created), `discoverable` (owners may suggest needs, default false), `emailNotifications` (stored only, default true).

### 8.2 Projects and needs
State machine `project.status`:

```
draft --publish (>=1 need)--> open --stop recruiting--> ongoing --close--> closed
draft --delete--> (removed, only if never published)
open --close--> closed
```

- `slug` = kebab-case of the title (max 60 characters) + `-` + 4 random characters from `abcdefghjkmnpqrstuvwxyz23456789`. Immutable after publish.
- Needs belong to a project; `need.status`: `draft` (project is draft), `open`, `filled` (assistant slots all accepted), `closed` (project closed or ongoing, or owner closed it).
- Assistant needs accept applications only when project is `open`, need is `open`, and `applyBy >= today (WIB)`.
- An assistant need's `applyBy` must fall within the project period: on or after the project `startDate` and on or before its `endDate`, when those dates are set. The API checks this on create and edit and returns a field error on `applyBy` (decided 28 Nov 2026).
- Editing a published need writes an audit event `edited` and notifies applicants with active applications.
- A need with applications cannot be deleted; it can be closed.

### 8.3 Skill match (F3.2)
Computed by the API for a (student, need) pair:

```
normalise(s) = lowercase, trim, collapse spaces
skillMatches(studentSkill, needSkill) =
    normalise(a) == normalise(b)
 or the words of the shorter one are a prefix of the words of the longer one
    ("python" matches "python basics")
S = (number of need skills matched by any student skill) / (number of need skills)   # 1.0 if the need lists no skills
P = 1 if need.program is empty or equals student.program (normalised), else 0
matchPercent = round_half_up(100 * (0.8 * S + 0.2 * P))
```

Explore sorts by `matchPercent` desc, then `applyBy` asc, then `createdAt` desc. Informant, funds and resource needs have no match percentage. Values in the design mockups are illustrative.

The Explore search box (`q`) matches, case-insensitively and as a substring, the need title, the project title and abstract, the project owner's name and the need's skill names (researcher name and skills added 28 Nov 2026).

### 8.4 Applications
State machine:

```
submitted --shortlist--> shortlisted
submitted|shortlisted --accept--> accepted    (needs a free slot; creates agreement draft)
submitted|shortlisted --decline--> declined
submitted|shortlisted --withdraw (student)--> withdrawn
```

- Unique active application per (need, student): enforced by a partial unique index.
- Owners cannot apply to needs of projects they own (`cannot_apply_own_project`).
- `matchPercent` is stored at submission time for stable sorting.
- The student's email is returned to the owner only when status is `accepted`.
- Declining (single or bulk) requires a `reason` of 5 to 500 characters after trimming, stored in `applications.decline_reason` and returned as `declineReason` to the owner and the student. The web asks for confirmation before accept and decline (decided 28 Nov 2026).
- CV: optional file with purpose `cv`, PDF only, up to 5 MB.

### 8.5 Research Agreements (F4)
Tables: `agreements` (one per accepted application) and `agreement_versions`.

Agreement fields: `status` in `draft | awaiting_student | change_requested | active | ended`, `activeVersionNo` (last version approved by both, nullable), `pendingVersionNo` (version in draft, sent or change requested, nullable).

Version state machine:

```
draft --send (owner)--> sent                           ownerApprovedAt = now
sent  --approve (student)--> approved                  studentApprovedAt = now; becomes active version; signed
sent  --request change (student, note)--> change_requested
change_requested --owner drafts next version--> (new version N+1 in draft)
any older approved version --> superseded when a newer version is approved
```

Rules:
- Version 1 is created as a draft when the application is accepted, pre-filled from the need (roles with degree `supporting`, hours per week, period from the project, recognition from the need).
- Only the latest version can be edited, and only while in `draft`.
- A version must have 1 to 5 roles, each unique, each with a degree; hours per week 1 to 40; `startDate <= endDate`; period within 52 weeks.
- The agreement is `active` when `activeVersionNo` is not null and today is not after `endDate + 7 days`; afterwards `ended`.
- While a newer version is pending, the active version stays in force (F4.4).
- `diff(vN-1, vN)` is computed by the API for "What changed in vN": hours, period, roles (added, removed, degree changed), recognition.
- On approval the API signs the version (Section 9) and writes audit event `approved` and `signed`.

### 8.6 Log entries (F5)
Tables: `log_entries` (one per agreement week) and `log_entry_versions` (immutable history).

- `weekNo = floor((workDate - startDate of the active version) / 7) + 1`; must be between 1 and the number of weeks in the period. `workDate` may be in the future as long as it is inside the agreement period (the future-date check was removed on 29 Nov 2026 to make testing easier).
- `weekStart = startDate + 7 * (weekNo - 1)`, `weekEnd = weekStart + 6`. `dueDate` = first Friday on or after `weekStart`.
- Unique `(agreementId, weekNo)`. Creating a second entry for the same week returns 409 `entry_exists_for_week` with the existing entry id.
- `creditRole` must be one of the roles in the active agreement version.
- `minutes` 30 to 2400, multiple of 30. Description 10 to 600 characters. `evidenceUrl` optional, `https://` only, max 500. `fileId` optional, purpose `evidence`.

Entry state machine (on the current version):

```
draft --submit--> pending
pending --verify (owner)--> verified        signed, audit "verified" + "signed"
pending --return (owner, note)--> returned   audit "returned"
returned --edit + resubmit (student)--> pending   same version number is updated (it was never verified)
verified --edit (student)--> NEW VERSION N+1 in pending; version N stays verified in history; audit "edited"
draft --delete (student)--> removed
```

- Only a draft or returned version can be modified in place. A verified version is never modified.
- **Verify and return require `project.ownerId == actor.id` and `entry.studentId != actor.id`** (F5.7). Admins cannot verify.
- Bulk verify applies the same checks per entry and reports per-entry results.
- The verify queue lists `pending` entries of the owner's projects, oldest `submittedAt` first.

### 8.7 Portfolio (F6)
Tables: `portfolios` (one per student), `portfolio_public_entries`, `portfolio_links`, `portfolio_snapshots`, `signing_keys`.

- Only entries whose current version is `verified` can be added to public entries.
- `POST /student/portfolio/sign`:
  1. Fails with 422 `portfolio_has_unverified_entries` if any selected entry is not verified, and `portfolio_empty` if none are selected.
  2. Fails with 403 `portfolio_mode_never` if the student set "Never public".
  3. If no active link exists, creates one with slug = kebab-case of the name + `-` + 6 random characters from the alphabet in Section 8.2.
  4. Builds the portfolio payload (Section 9.3), canonicalises, signs with both keys, stores a new snapshot, marks the previous snapshot of this link `supersededAt = now`.
  5. Writes audit event `signed`.
- Signature status shown in C8: `up_to_date` when the current payload hash equals the latest snapshot hash, otherwise `needs_resign`.
- `POST /student/portfolio/revoke` sets the active link to `revoked`, writes audit `revoked`, notifies nobody else. A later sign creates a new link and slug (F6.8).
- QR: `GET /student/portfolio/qr.png` and `qr.svg` encode `APP_BASE_URL + "/verify/" + slug`, error correction level M, quiet zone 4 modules.

### 8.8 Notifications (F10)
Created inside the same transaction as the event that causes them.

| Kind | To | Title example | Link |
|---|---|---|---|
| `application_submitted` | owner | "New applicant for research assistant" | `/owner/applicants?need=` |
| `application_status` | student | "Shortlisted for writing assistant" | `/student/applications` |
| `agreement_ready` | student | "Agreement version 2 is ready" | `/student/agreements/{id}` |
| `agreement_change_requested` | owner | "Nadia Putri requested a change" | `/owner/agreements/{id}` |
| `agreement_approved` | owner | "Agreement version 2 approved" | `/owner/agreements/{id}` |
| `log_due` | student | "Week 8 log is due Friday" | `/student/logbook` |
| `entry_submitted` | owner | "New log entry to verify" | `/owner/verify` |
| `entry_returned` | student | "Week 7 was returned" | `/student/logbook?entry=` |
| `entry_verified` | student | "Week 6 verified and signed" | `/student/portfolio` |
| `consent_received` (FD) | owner | "New informant consent" | `/owner/sessions` |
| `pledge_received` (FD) | owner | "New simulated pledge" | `/owner/funding` |

`log_due` is produced by a daily job at 08:00 WIB inside the API process (ticker with a Postgres advisory lock so only one instance runs it) for active agreements whose week has no submitted entry by its due date minus 2 days.

### 8.9 Audit log (F11.3)
- Table `audit_events` is append-only: a trigger raises an exception on `UPDATE` and `DELETE`.
- Actions: `sign_in`, `sign_in_blocked` (domain only), `verified`, `returned`, `signed`, `revoked`, `edited`, `approved`, `change_requested`, `domain_added`, `domain_removed`, `account_deletion_requested`, and FD: `consent_given`, `consent_withdrawn`, `pledge_simulated`.
- Each row: `at`, `actorId` (nullable), `actorLabel`, `action`, `subjectType`, `subjectId`, `subjectLabel` (for example "PH-REC-0006 Nadia Putri, week 6"), `hash` (content hash when relevant), `meta` (JSON, no personal data beyond names shown in the UI).
- CSV export streams the filtered rows.

## 9. Signing and verification

### 9.1 Keys
- Two key pairs: Ed25519 and ML-DSA-65 (FIPS 204). Generated once per environment with `go run ./cmd/keygen -out <dir>`, which writes `ed25519.seed` and `mldsa65.seed` (32-byte seeds, mode 0400) and prints the public keys and key IDs.
- Private seeds live only in the secrets directory mounted read-only into the API container (`SIGNING_KEY_DIR`). They are never committed, never stored in the database, never logged.
- Public keys are stored in `signing_keys` on startup (insert if missing). Retired keys stay so old snapshots still verify.
- `keyId` = first 8 bytes of SHA-256(public key bytes), lowercase hex (16 characters).
- `fingerprint` = first 16 bytes of SHA-256(public key bytes), uppercase hex pairs joined with `:` (the design shows `9C:41:7B:...`).
- `GET /api/v1/public/keys` returns all keys with algorithm, keyId, fingerprint, public key (base64), createdAt, retiredAt.

### 9.2 Canonical form and messages
- Payloads are JSON objects canonicalised with **RFC 8785 (JCS)**: UTF-8, keys sorted by UTF-16 code units, no insignificant whitespace. Payloads contain only strings, integers, booleans, arrays and objects (no floats, no nulls; omit absent optional fields).
- `contentHash` = lowercase hex SHA-256 of the canonical bytes.
- The signed message is `"PaperHouse/v1/" + kind + "\n"` followed by the canonical bytes, where `kind` is `portfolio`, `entry` or `agreement` (domain separation).
- Ed25519: `ed25519.Sign(priv, message)`. ML-DSA-65: `(*mldsa.PrivateKey).Sign` from `crypto/mldsa` with `&mldsa.Options{Context: "paperhouse-v1"}` (the Go 1.27 API supports a context string, so it is used); verification passes the same context.
- Store: canonical bytes as `text` (never as `jsonb`, which reorders keys), `contentHash`, `sigEd25519`, `sigMldsa` (bytea), `keyIdEd25519`, `keyIdMldsa`, `signedAt`.
- A signature set is **valid only if both signatures verify** with the keys referenced by their key IDs.

### 9.3 Portfolio payload (v1)
All numbers are integers. Example (values from seed):

```json
{
  "v": 1,
  "kind": "portfolio",
  "slug": "nadia-putri-7f3k9q",
  "signedAt": "2026-10-28T09:42:00Z",
  "student": {
    "id": "0192f1c4-...",
    "name": "Nadia Putri",
    "program": "Information Systems",
    "semester": 5,
    "faculty": "Faculty of Computing",
    "campus": "Universitas Demo Nusantara"
  },
  "projects": [
    {
      "id": "0192f1c4-...",
      "title": "Mapping student commuting patterns in Greater Jakarta",
      "startDate": "2026-09-01",
      "endDate": "2026-10-27",
      "owner": { "name": "Dr. Rina Kartika", "title": "Lecturer in Information Systems" },
      "agreement": {
        "code": "PH-AGR-0012",
        "version": 2,
        "hoursPerWeek": 6,
        "roles": [
          { "role": "investigation", "degree": "lead" },
          { "role": "data_curation", "degree": "equal" },
          { "role": "visualization", "degree": "supporting" }
        ],
        "recognition": "Named in acknowledgements, co-author if the data chapter is published."
      },
      "entries": [
        {
          "code": "PH-REC-0001",
          "version": 1,
          "weekNo": 1,
          "weekStart": "2026-09-01",
          "weekEnd": "2026-09-07",
          "minutes": 360,
          "role": "investigation",
          "description": "Drafted survey questions and pilot-tested them with 5 students",
          "verifiedBy": "Dr. Rina Kartika",
          "verifiedAt": "2026-09-09T02:10:00Z"
        }
      ]
    }
  ],
  "totals": { "projects": 1, "minutes": 2160, "roles": 3, "entries": 6 }
}
```

Ordering rules (so the same data always yields the same bytes): projects by `startDate` then `id`; roles by the CRediT order in Appendix E; entries by `weekNo`. Evidence links, attachments and emails are **never** in the payload.

Entry payload (`kind: "entry"`): `{ v, kind, code, version, agreementCode, agreementVersion, studentId, weekNo, weekStart, weekEnd, workDate, minutes, role, description, verifiedBy, verifiedAt }` plus `evidenceUrlHash` and `fileSha256` when present (hashes only).
Agreement payload (`kind: "agreement"`): `{ v, kind, code, version, projectId, ownerId, studentId, roles[], hoursPerWeek, startDate, endDate, recognition, ownerApprovedAt, studentApprovedAt }`.

### 9.4 Verify algorithm (`GET /api/v1/public/verify/{slug}`)

```
link = find portfolio_link by slug
if not found                 -> 404 not_found
if link.status == revoked    -> status "revoked", checks: [linkActive: fail], no entries, no diff
snap = latest snapshot of link
current = buildPortfolioPayload(student, publicEntries, signedAt = snap.signedAt, slug = link.slug)
currentBytes = jcs(current)

sigOnSnapshot  = sha256(snap.canonical) == snap.contentHash
                 and verifyBoth(snap.signatures, message("portfolio", snap.canonical))
sigOnCurrent   = verifyBoth(snap.signatures, message("portfolio", currentBytes))

if not sigOnSnapshot:        status "invalid_signature"   (stored snapshot was tampered with)
else if sigOnCurrent:        status "valid"
else:                        status "changed", diff = jsonDiff(parse(snap.canonical), current)
```

Response: `status`, `checks` (`signature`, `unchanged`, `linkActive`, each `pass|fail` with a sentence), `summary` (name, program, campus, totals, projects with roles), `diff` (list of `{ path, label, before, after, changedAt }` where `label` is human text like "Week 6 · Hours"), `technical` (`recordHash` = snapshot hash, `currentHash`, `signedAt`, `checkedAt`, keys with algorithm and fingerprint). The response must not include email, evidence or anything not in the payload. Set `Cache-Control: no-store`. Do not log the visitor's IP beyond the rate limiter's in-memory counter.

UI mapping: `valid` -> A4, `changed` -> A5 changed view, `revoked` -> A5 revoked view, `invalid_signature` -> A5 changed view with headline "This record's signature does not match" and no diff table.

### 9.5 Mandatory security tests (PRD F5, F6)
1. Editing a verified entry that is in a signed portfolio makes `/verify` return `changed` with the right diff.
2. Changing one byte of `portfolio_snapshots.canonical` directly in the database makes `/verify` return `invalid_signature`.
3. Replacing only the Ed25519 signature with a valid signature over other data, or only the ML-DSA signature, makes `/verify` fail (both must hold).
4. A user who is both student and owner cannot verify their own entry (403 `cannot_verify_own_entry`).
5. A student cannot read another student's entries, agreements or files (403 or 404).
6. A revoked link never returns entries.

## 10. Data model

The reference DDL is [schema.sql](schema.sql). The first migration (`000001_init.up.sql`) is created from it in Phase 0. Final Day tables are in the second half of schema.sql under the `FINAL DAY` banner and are migrated only on 16 Dec 2026, one migration per feature so the three Final Day tasks never conflict: `000002_paste_drafts` (F7), `000003_informant_consent` (F8), `000004_funding` (F9).

Entity overview:

| Table | Purpose | Key relations |
|---|---|---|
| `users` | Account, capabilities, profile, privacy | |
| `skills`, `user_skills` | Normalised skill names | users |
| `campus_domains` | Allowlist | |
| `blocked_signins` | Count per domain per day | |
| `sessions` | Refresh token families | users |
| `projects` | Research projects | owner -> users |
| `needs`, `need_skills`, `need_credit_roles` | Needs per project | projects |
| `applications` | Student applications | needs, users, files |
| `agreements`, `agreement_versions`, `agreement_version_roles` | Versioned agreements | applications |
| `log_entries`, `log_entry_versions` | Weekly entries and history | agreements |
| `portfolios`, `portfolio_public_entries`, `portfolio_links`, `portfolio_snapshots` | Portfolio and signatures | users, log_entries |
| `signing_keys` | Public keys | |
| `files` | Uploaded files metadata | users |
| `notifications` | In-app notifications | users |
| `audit_events` | Append-only audit | |
| `deletion_requests` | Account deletion requests (P2) | users |
| `saved_needs`, `resource_offers` | P2 | needs |
| FD: `informant_sessions`, `consents`, `funding_goals`, `pledges`, `paste_drafts` | Final Day | needs, projects |

## 11. API surface

The full contract is `api/openapi.yaml`. Summary (all paths under `/api/v1`):

| Method and path | Cap | Purpose | Req |
|---|---|---|---|
| GET `/config` | public | Feature flags, demo login, app base URL | F1.8 |
| GET `/auth/google/start` | public | Start OIDC | F1.1 |
| GET `/auth/google/callback` | public | OIDC callback | F1.1 |
| GET `/auth/blocked` | public | Blocked sign-in details | F1.2 |
| POST `/auth/demo` | public (flag) | Demo sign-in | F1.8 |
| POST `/auth/refresh` | cookie | Rotate tokens | F1.6 |
| POST `/auth/logout` | any | Sign out | F1.6 |
| POST `/auth/logout-all` | any | Sign out everywhere | F1.6 |
| GET `/me` | any | Current user | F1 |
| PATCH `/me/profile` | any | Edit profile and skills | F1.7 |
| PATCH `/me/privacy` | any | Privacy settings | F1.7 |
| PATCH `/me/view` | any | Last view switch | F1.5 |
| POST `/me/onboarding` | any | Finish onboarding (roles, profile, privacy, acknowledgement) | F1.4 |
| POST `/me/deletion-request` | any | Request deletion | F1.7 |
| GET `/reference/credit-roles` | public | 14 roles with definitions | F4 |
| GET `/reference/skills?q=` | any | Skill suggestions | F1.4 |
| GET `/reference/programs` | any | Study programs | F1.4 |
| GET `/public/projects/{slug}` | public | Public project page | F2.5 |
| GET `/needs` | student | Explore | F3.1 |
| GET `/student/projects/{slug}` | student | Project with my application and match | F3 |
| POST `/needs/{needId}/applications` | student | Apply | F3.3 |
| GET `/student/applications` | student | My applications | F3.4 |
| POST `/student/applications/{id}/withdraw` | student | Withdraw | F3.4 |
| GET `/student/dashboard` | student | C1 data | F3 to F6 |
| GET `/owner/dashboard` | owner | D1 data | F2.6 |
| GET, POST `/owner/projects` | owner | List, create | F2 |
| GET, PATCH, DELETE `/owner/projects/{id}` | owner | Read, edit, delete draft | F2 |
| POST `/owner/projects/{id}/publish` | owner | Publish | F2.4 |
| POST `/owner/projects/{id}/status` | owner | Stop recruiting or close | F2.1 |
| POST `/owner/projects/{id}/needs` | owner | Add need | F2.2 |
| PATCH, DELETE `/owner/needs/{needId}` | owner | Edit, delete need | F2.2 |
| GET `/owner/needs/{needId}/applications` | owner | Applicants | F3.6 |
| GET `/owner/applications/{id}` | owner | Applicant detail | F3.6 |
| POST `/owner/applications/{id}/decision` | owner | Shortlist, decline, accept | F3.6, F3.7 |
| POST `/owner/applications/bulk-decision` | owner | Bulk shortlist or decline | F3.6 |
| POST `/files` | any | Upload | F3.3, F5.1 |
| GET `/files/{id}` | any (authorised) | Download | F3.6, F5 |
| GET `/agreements` | student or owner | List mine | F4 |
| GET `/agreements/{id}` | party | Agreement with versions and diff | F4.5 |
| PUT `/owner/agreements/{id}/draft` | owner | Create or update draft version | F4.2 |
| POST `/owner/agreements/{id}/send` | owner | Send draft | F4.2 |
| POST `/student/agreements/{id}/approve` | student | Approve version | F4.3 |
| POST `/student/agreements/{id}/request-change` | student | Request change | F4.3 |
| GET `/student/agreements/{id}/entries` | student | Logbook | F5.8 |
| POST `/student/agreements/{id}/entries` | student | New entry | F5.1 |
| PATCH `/student/entries/{id}` | student | Edit (new version if verified) | F5.3, F5.6 |
| POST `/student/entries/{id}/submit` | student | Submit | F5.3 |
| DELETE `/student/entries/{id}` | student | Delete draft | F5.3 |
| GET `/entries/{id}` | party | Entry with version history | F5.6 |
| GET `/owner/verify-queue` | owner | Pending entries | F5.4 |
| POST `/owner/entries/{id}/verify` | owner | Verify | F5.4 |
| POST `/owner/entries/{id}/return` | owner | Return with note | F5.4 |
| POST `/owner/entries/bulk-verify` | owner | Bulk verify | F5.4 |
| GET `/student/portfolio` | student | Portfolio manager | F6.2 |
| PUT `/student/portfolio/public-entries` | student | Choose public entries | F6.2 |
| POST `/student/portfolio/sign` | student | Sign or re-sign | F6.3 |
| POST `/student/portfolio/revoke` | student | Revoke link | F6.8 |
| GET `/student/portfolio/qr.png`, `/qr.svg` | student | QR download | F6.6 |
| GET `/public/portfolios/{slug}` | public | Public portfolio | F6.5 |
| GET `/public/verify/{slug}` | public | Verify | F6.7 |
| GET `/public/keys` | public | Public keys | F6.7 |
| GET `/notifications` | any | List | F10 |
| POST `/notifications/read` | any | Mark read (ids or all) | F10 |
| GET, POST `/admin/domains` | admin | List, add | F11.1 |
| DELETE `/admin/domains/{domain}` | admin | Remove (typed confirm) | F11.1 |
| GET `/admin/blocked-signins` | admin | Last 7 days | F11.2 |
| GET `/admin/users` | admin | Users | F11.4 |
| GET `/admin/audit`, `/admin/audit.csv` | admin | Audit log | F11.3 |
| GET `/healthz`, `/readyz` | public | Liveness, readiness (DB ping) | ops |
| **FD** POST `/owner/projects/{id}/paste-drafts` | owner | Gemini draft | F7 |
| **FD** GET, POST `/owner/projects/{id}/sessions`; PATCH `/owner/sessions/{id}` | owner | Informant sessions | F8.1 |
| **FD** GET `/owner/projects/{id}/consents`, `.csv` | owner | Consent records | F8.5 |
| **FD** GET `/public/sessions/{slug}` | public | Consent page content | F8.2 |
| **FD** POST `/public/sessions/{slug}/consents` | public | Agree | F8.3 |
| **FD** GET `/public/consents/{token}`; POST `/public/consents/{token}/withdraw` | public (token) | Receipt, withdraw | F8.3, F8.4 |
| **FD** GET, POST `/owner/projects/{id}/funding-goals`; PATCH `/owner/funding-goals/{id}` | owner | Goals | F9.1 |
| **FD** GET `/owner/funding-goals/{id}/pledges` | owner | Supporters | F9.3 |
| **FD** POST `/public/funding-goals/{id}/pledges` | public | Simulated pledge | F9.2 |

## 12. Authorisation matrix

| Resource and action | Anonymous | Student (self) | Student (other) | Owner (own project) | Owner (other project) | Admin |
|---|---|---|---|---|---|---|
| Read public project page | yes | yes | yes | yes | yes | yes |
| Explore needs, apply | no | yes | | no for own project | yes as student if `isStudent` | no |
| Read application | no | own | no | applications to own needs | no | no |
| Decide application | no | no | no | yes | no | no |
| Read agreement | no | own | no | own project | no | no |
| Draft and send agreement | no | no | no | yes | no | no |
| Approve or request change | no | own | no | no | no | no |
| Create or edit entry | no | own, active agreement | no | no | no | no |
| Verify or return entry | no | **never own** | no | yes, if entry student is not the owner | no | **no** |
| Read entry files | no | own | no | own project | no | no |
| Manage portfolio | no | own | no | no | no | no |
| Read public portfolio and verify | yes | yes | yes | yes | yes | yes |
| Domains, audit, users | no | no | no | no | no | yes |

Unauthorised access to an object that exists returns 404 when revealing its existence would leak data (another student's entry), otherwise 403.

## 13. Files

- `POST /files` multipart: `file`, `purpose` (`cv` | `evidence` | `avatar`).
- Allowed: `cv` PDF up to 5 MB; `avatar` PNG, JPG or WebP up to 2 MB; `evidence` PDF, CSV, PNG, JPG, MD, TXT up to 10 MB (`MAX_UPLOAD_MB`). The type is detected from content (first 512 bytes) and must match the extension.
- Stored at `UPLOAD_DIR/<yyyy>/<mm>/<uuid>` with no extension; metadata in `files` with SHA-256.
- Download sets `Content-Disposition: attachment; filename="<original>"`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: sandbox`.
- Files are never public. A file attached to an entry or application is readable only by the parties of that entry or application. A profile photo (`PUT /me/avatar` with an uploaded `avatar` file, migration `000002_user_avatars`) is readable by any signed-in user while it is set.
- Rate limit: 20 uploads per hour per user.

## 14. Final Day features (built early, behind flags)

The organisers allowed finishing the application before Final Day (27 Nov 2026). Migrations: `000003_funding`, `000004_informant_consent`, `000005_paste_drafts`. The Gemini client uses API version `v1beta` and `GEMINI_MODEL` (default `gemini-3.1-flash-lite`, which passed the 4 of 5 fixture check). `GET /public/funding-goals/{id}` serves the pledge sheet.

### 14.1 F7 Paste-to-post
- `POST /owner/projects/{id}/paste-drafts` with `{ "message": "..." }` (1 to 2,000 characters).
- Redaction before sending: remove email addresses, Indonesian phone numbers (`(\+62|62|0)[ -]?8[0-9\- ]{7,13}`), URLs, and any line that starts with `Hubungi`, `Contact`, `CP`, `WA` (case-insensitive). Store the redacted text and the model output in `paste_drafts`.
- Gemini request: model `GEMINI_MODEL`, temperature 0.2, `responseMimeType: application/json`, `responseSchema` equal to the `PasteDraft` schema in openapi.yaml, timeout 20 s, one retry on 5xx.
- System instruction (keep in `platform/gemini/prompt.go`): "You extract one research need from an Indonesian or English recruitment message. Return only fields present or clearly implied in the message. For each field give the exact source phrase. Use these CRediT role keys only: <list>. Leave a field empty and add a reason when the message does not say it. Never invent names, contacts or numbers."
- The API validates and normalises the output (dates to `YYYY-MM-DD` using the current year in WIB, hours 1 to 40, roles from the enum). Invalid fields become empty with reason "Could not read this field".
- The UI marks each field `aiDrafted: true`; the owner confirms each field; "Publish" calls the normal `POST /owner/projects/{id}/needs` with `source: "paste"`.
- Rate limit: 10 drafts per hour per owner. Behind `FEATURE_PASTE_TO_POST`.

### 14.2 F8 Informant sessions and consent
- Owner creates sessions for an Informant need: topic, place or online, start and end time, slots (1 to 50), consent text (`why`, `whatWeRecord`, `retention`, `rights`), consent version (`v1.2`), retain-until date.
- Public consent page shows project, owner name, topic, duration and the consent text only.
- `POST /public/sessions/{slug}/consents` with `{ "agree": true, "consentVersion": "v1.2" }`: requires a free slot, assigns the next code `INF-NN` within the project, stores `agreedAt`, returns a one-time `receiptToken` (32 random bytes, base64url; only its SHA-256 is stored) and the session details (time, place, owner contact).
- `GET /public/consents/{token}` shows the receipt; `POST /public/consents/{token}/withdraw` sets `withdrawnAt` and `deleteBy = withdrawnAt + 7 days`, frees the slot, writes audit `consent_withdrawn`.
- Owner list shows code, agreed time, status, withdrawn and deletion dates. CSV export has the same columns, no names.
- Rate limit 5 consents per 10 minutes per IP. Behind `FEATURE_CONSENT`.

### 14.3 F9 Funding goals (simulation)
- Owner creates goals for a Funds need: title, purpose, target (Rp10.000 to Rp1.000.000.000), open until.
- `POST /public/funding-goals/{id}/pledges` with `{ amount, displayName, anonymous, supporterType, message, acknowledgeSimulation: true }`. Amount Rp10.000 to Rp100.000.000. `acknowledgeSimulation` must be true. Column `simulated` has a check constraint `simulated = true`.
- Progress: `pledged = sum(amount)`, `percent = floor(100 * pledged / target)` capped at 100 for the bar (show real percent in text), `remaining = max(0, target - pledged)`, `supporters = count`.
- Every response for funding includes `"simulation": true`; every UI showing funding renders the "Simulation: no real money moves" label.
- Rate limit 5 pledges per 10 minutes per IP. Behind `FEATURE_FUNDING`.

## 15. Security controls

| Control | Implementation |
|---|---|
| Transport | HTTPS only via Caddy; HSTS (max-age 1 year) |
| Headers (web and API) | `Content-Security-Policy` (self, Google Fonts, `accounts.google.com` for redirects), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera only on `/verify` if a scanner is added) |
| Auth | OIDC with PKCE and state, verified ID tokens, rotating refresh tokens with reuse detection |
| CSRF | Double-submit cookie (Section 7.3), SameSite=Lax |
| SQL | Parameterised queries only; whitelisted sort and filter columns |
| Input | Validated in web (zod) and API (validator + domain); length limits from Appendix D; HTML is never rendered from user input (React escapes; no `dangerouslySetInnerHTML`) |
| Rate limits | Per IP for public endpoints, per user for authenticated ones (Appendix A values); 429 with `Retry-After` |
| Secrets | Environment and mounted files only; `.env` is git-ignored; `.env.example` lists names without values |
| Logging | No tokens, no cookies, no emails, no request bodies in logs; IPs only as salted hashes where needed |
| Data minimisation | Only name, campus email, profile, skills and research records; no national ID numbers |
| Deletion | Account deletion request reviewed by admin; deletes profile and logbook within 30 days, revokes portfolio links; owners keep their project records (anonymised student name "Former member") |
| Dependencies | `govulncheck` and `pnpm audit --prod` in CI |

## 16. Seed data (`cmd/seed`)

- Command: `go run ./cmd/seed -anchor 2026-12-16 -reset`. All dates are computed relative to the anchor date so that the demo is always "live": the commuting project agreement runs 8 weeks ending in the anchor's week; entries 1 to 6 are verified, week 7 returned with note "Please attach the cleaned CSV.", week 8 pending.
- Domains: `demo.ac.id` (staff), `student.demo.ac.id` (students).
- Users: the personas in PRD Section 3 with the skills shown in the design (Nadia: Python, Survey design, Data cleaning, Figma).
- Projects (owner Dr. Rina Kartika): "Mapping student commuting patterns in Greater Jakarta" (open: assistant 2 slots, informant 20, funds Rp4.500.000 FD only, resources 2 GPS loggers), "Peer tutoring attendance patterns" (ongoing), "Wayfinding for first-year students" (draft), "Library seat usage survey" (closed).
- Other projects: "Low-cost air quality sensors for campus classrooms" (Fajar Pratama, hardware assistant), "Chatbot for academic advising FAQ" (Dr. Hendra Wijaya, writing assistant).
- Applications for the commuting assistant need: Nadia (accepted), Bima (shortlisted, later accepted for a second slot), Clara, Dimas, Elsa (submitted), with the motivations from D4.
- Agreement `PH-AGR-0012`: v1 8 h/week (change requested "Lowered so it fits around midterms."), v2 6 h/week approved by both and signed.
- Nadia's portfolio: entries weeks 1 to 6 public and signed.
- Signing keys must exist before seeding (the seed signs agreement v2, entries and the portfolio with the real keys).
- Final Day seed additions (sessions, consents INF-01 to INF-07, funding goal and six pledges from E3) live in `cmd/seed` behind the same feature flags.

## 17. Testing

| Level | Tool | Scope | Runs |
|---|---|---|---|
| Go unit | `go test` | domain state machines, skill match, week maths, canonical JSON (RFC 8785 test vectors), signer, redaction (F7) | every push |
| Go integration | `go test -tags=integration` with Postgres service | repositories, services with transactions, handlers through Fiber `app.Test` | every push |
| Web unit | Vitest + Testing Library | formatters, zod schemas, key components (RecordCard, VerificationSeal, NeedCard, Stepper) | every push |
| End to end | Playwright against Docker Compose with seed and demo login | journeys J1 to J7 below, at 1440 and 390 widths | every push to `main` and every PR |
| Accessibility | `@axe-core/playwright` on main screens | no serious or critical violations | in e2e |
| Usability | Think-aloud with 5 students, 2 lecturers (7 to 15 Dec) | 3 tasks, SUS | manual |

End-to-end journeys:
- **J1** Owner (demo) creates a project with an assistant need and publishes; the public page shows it.
- **J2** Student (demo) finds it on Explore, sees a match percentage, applies; application shows Submitted.
- **J3** Owner shortlists, accepts, drafts and sends the agreement; student requests a change; owner sends v2; student approves; both see Active v2.
- **J4** Student logs a week; owner returns with a note; student resubmits; owner verifies.
- **J5** Student selects public entries, signs, copies link; `/verify/{slug}` shows Valid.
- **J6** Student edits a verified public entry (hours 6 to 9); `/verify/{slug}` shows Changed with the diff.
- **J7** Student revokes the link; `/verify/{slug}` shows Revoked.
- Plus every test in Section 9.5.

Coverage target: 80% of `internal/domain` and `internal/usecase` lines. Acceptance criteria in PRD.md must each map to at least one test (write the requirement ID in the test name, for example `TestVerify_F5_7_CannotVerifyOwnEntry`).

## 18. Deployment and operations

### 18.1 Containers
- `web`: multi-stage build, `node:24-alpine`, Next.js standalone output, runs as non-root, port 3000.
- `api`: multi-stage build, `golang:1.27` builder, `gcr.io/distroless/static-debian12:nonroot` runtime, port 8080. Runs migrations on start when `MIGRATE_ON_START=true` (staging) or via `api migrate up` (production).
- `db`: `postgres:17-alpine`, volume `db_data`, no published port, network `paperhouse_internal` only.
- `backup`: nightly `pg_dump -Fc` at 02:00 WIB to `/backups`, keeps 14 days, copies off the server with `rclone` (remote configured as a secret).
- All services: `restart: unless-stopped`, health checks (`/api/v1/readyz`, web `/`).

### 18.2 Networks and Caddy
- `paperhouse_internal` (bridge, internal) for api and db; `caddy` (external, already used by the existing Caddy container) for web and api.
- `deploy/Caddyfile.snippet`:
  ```
  paperhouse.<domain> {
      encode zstd gzip
      header Strict-Transport-Security "max-age=31536000"
      handle /api/* {
          reverse_proxy paperhouse-api:8080
      }
      handle {
          reverse_proxy paperhouse-web:3000
      }
  }
  ```
  Same block for `staging-paperhouse.<domain>` pointing at the staging containers.

### 18.3 CI/CD (GitHub Actions)
- `ci.yml` on every push and PR: Go (`go vet`, `staticcheck`, `govulncheck`, unit and integration tests with a Postgres service), web (`pnpm lint`, `tsc --noEmit`, `vitest`, `next build`, `gen:api` must not produce a diff), e2e (compose up, seed, Playwright, upload report).
- `commit-hygiene.yml` on PRs: fails if any commit message or PR body contains AI attribution (`Co-Authored-By: Claude`, `noreply@anthropic.com`, `Generated with`, `Claude-Session:`).
- `deploy-staging.yml` on push to `main`: build and push images `ghcr.io/benditandayusaputra/paperhouse-{web,api}:sha-<short>`, SSH to the server, `docker compose -f deploy/compose.staging.yml pull && up -d`.
- `deploy-production.yml` on tag `v*`: same with `compose.production.yml` and the tag.
- Repository secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`. Server-side `.env` files hold app secrets; CI never sees them.

### 18.4 Local fallback (risk "server outage during judging")
`docker compose up -d && make seed` on a team laptop runs the full stack with demo sign-in at http://localhost:3000. Rehearse it before Final Day (PLAN.md task T3.7).

### 18.5 Makefile targets
`make dev` (db + api with live reload + web), `make db`, `make api`, `make web`, `make migrate`, `make seed`, `make keygen`, `make gen-api`, `make test`, `make e2e`, `make lint`, `make hooks` (sets `core.hooksPath .githooks`).

### 18.6 Observability
- `slog` JSON logs with `requestId`, method, path template, status, duration, user ID (never email).
- `/api/v1/healthz` (process up) and `/api/v1/readyz` (DB ping, keys loaded).
- Error codes on error screens (for example `EXP-503`) are derived from the route and HTTP status so a user can report them.

---

## Appendix A. Environment variables

API (`apps/api/.env.example`):

| Name | Example | Notes |
|---|---|---|
| `APP_ENV` | `local` | `local`, `staging`, `production` |
| `APP_BASE_URL` | `http://localhost:3000` | Used for redirects and QR URLs |
| `API_ADDR` | `:8080` | |
| `DATABASE_URL` | `postgres://paperhouse:paperhouse@localhost:5432/paperhouse?sslmode=disable` | |
| `MIGRATE_ON_START` | `true` | |
| `GOOGLE_CLIENT_ID` | | |
| `GOOGLE_CLIENT_SECRET` | | secret |
| `GOOGLE_REDIRECT_URL` | `http://localhost:8080/api/v1/auth/google/callback` | |
| `JWT_SECRET` | | secret, at least 32 random bytes |
| `COOKIE_SECRET` | | secret, HMAC for `ph_oauth` and `ph_blocked` |
| `COOKIE_SECURE` | `false` | `true` outside local |
| `ACCESS_TOKEN_TTL` | `15m` | |
| `REFRESH_TOKEN_TTL` | `336h` | |
| `SIGNING_KEY_DIR` | `./.keys` | `/run/secrets/paperhouse` in containers |
| `UPLOAD_DIR` | `./.uploads` | `/data/uploads` in containers |
| `MAX_UPLOAD_MB` | `10` | |
| `DEMO_LOGIN_ENABLED` | `true` | |
| `SEED_RESET` | `false` | staging only |
| `FEATURE_PASTE_TO_POST` | `false` | FD |
| `FEATURE_CONSENT` | `false` | FD |
| `FEATURE_FUNDING` | `false` | FD |
| `GEMINI_API_KEY` | | secret, FD |
| `GEMINI_MODEL` | | FD, use the current Gemini Flash model (for example the `gemini-flash-latest` alias) |
| `RATE_LIMIT_PUBLIC_PER_MIN` | `60` | verify, public pages |
| `RATE_LIMIT_AUTH_PER_MIN` | `10` | sign-in endpoints |
| `IP_HASH_SALT` | | secret |
| `LOG_LEVEL` | `info` | |

Web (`apps/web/.env.example`):

| Name | Example | Notes |
|---|---|---|
| `API_INTERNAL_URL` | `http://localhost:8080` | `http://paperhouse-api:8080` in containers |
| `NEXT_PUBLIC_API_MOCK` | `0` | `1` only on a developer machine |
| `NEXT_PUBLIC_SITE_NAME` | `PaperHouse` | |

Feature flags and `demoLogin` reach the web through `GET /api/v1/config`, not through `NEXT_PUBLIC_*`, so one switch controls both.

## Appendix B. Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `bad_request` | Malformed JSON or parameters |
| 401 | `unauthenticated` | No valid session |
| 401 | `token_expired` | Access token expired; client should refresh |
| 401 | `session_revoked` | Refresh token reused or revoked |
| 403 | `forbidden` | Capability or ownership missing |
| 403 | `csrf_failed` | CSRF header missing or wrong |
| 403 | `domain_not_allowed` | Sign-in domain not on allowlist |
| 403 | `cannot_verify_own_entry` | F5.7 |
| 403 | `cannot_apply_own_project` | F3.5 |
| 403 | `portfolio_mode_never` | Student chose never public |
| 403 | `feature_disabled` | FD feature flag off, or demo login off |
| 404 | `not_found` | |
| 409 | `already_applied` | Active application exists |
| 409 | `entry_exists_for_week` | F5.2 |
| 409 | `version_conflict` | Approving or editing a version that is not the latest |
| 409 | `invalid_transition` | State machine does not allow the action |
| 409 | `no_slots_left` | Accepting beyond slots, or consent beyond session slots |
| 413 | `file_too_large` | |
| 415 | `unsupported_file_type` | |
| 422 | `validation_failed` | Field errors in `fields` |
| 422 | `project_has_no_needs` | F2.4 |
| 422 | `agreement_not_active` | Logging without an active agreement |
| 422 | `portfolio_empty` | Signing with no public entries |
| 422 | `portfolio_has_unverified_entries` | F6.4 |
| 422 | `simulation_not_acknowledged` | F9.2 |
| 429 | `rate_limited` | |
| 502 | `upstream_failed` | Google or Gemini error |
| 500 | `internal` | Unexpected; message is generic |

## Appendix C. F7 sample messages (test fixtures)

Store as `apps/api/testdata/paste/*.txt` with expected JSON next to each. Done when at least 4 of 5 produce the expected fields (F7 done-when).

1. `01_assistant_full.txt`
   ```
   Dicari 2 asisten riset untuk proyek pemetaan pola komuter mahasiswa Jabodetabek.
   Tugas: survei dan wawancara, rapikan data di Google Sheets. Lebih baik kalau bisa Python dasar.
   6 jam per minggu, 8 minggu, mulai 1 September. Daftar sebelum 29 Agustus.
   Hubungi Bu Rina.
   ```
   Expected: type assistant; title "Research assistant, data collection" (or equivalent); roles investigation, data_curation; skills Survey design, Google Sheets, Python basics; hoursPerWeek 6; durationWeeks 8; slots 2; startDate 09-01; applyBy 08-29.
2. `02_assistant_no_hours.txt`: same as 1 without "6 jam per minggu". Expected: hoursPerWeek empty with reason "The message has no hours".
3. `03_informant.txt`
   ```
   Halo teman-teman! Kami butuh 20 mahasiswa yang setiap hari naik KRL atau TransJakarta ke kampus untuk wawancara 45 menit, bisa online atau di kampus. Wawancara minggu depan.
   ```
   Expected: type informant; targetCount 20; sessionMinutes 45; mode both.
4. `04_assistant_english.txt`
   ```
   Looking for 1 research assistant (software) for our low-cost air quality sensor project. Arduino and basic Python needed. Around 4 hours a week for 6 weeks, onsite at the IoT lab. Apply by 5 Sept. DM Fajar 0812-3456-7890.
   ```
   Expected: type assistant; roles investigation, software; skills Arduino, Python basics; hoursPerWeek 4; durationWeeks 6; slots 1; where onsite; applyBy 09-05; the phone number never reaches Gemini.
5. `05_resource.txt`
   ```
   Lab mana yang bisa pinjamkan 2 GPS logger selama 2 bulan untuk penelitian komuter? Kami kembalikan dalam kondisi baik.
   ```
   Expected: type resources; item "GPS logger"; quantityNeeded 2.

## Appendix D. Field limits (web and API must match)

| Field | Limit |
|---|---|
| Project title | 5 to 140 chars |
| Project abstract | up to 1,500 chars |
| Need title | 3 to 100 chars |
| Need skills | 1 to 10, each 2 to 40 chars |
| Need CRediT roles | 1 to 5 |
| Need hours per week | integer 1 to 40 |
| Need duration | integer 1 to 52 weeks |
| Need slots | integer 1 to 20 |
| Informant target | 1 to 500 |
| Funds target | Rp10.000 to Rp1.000.000.000 |
| Motivation | 30 to 500 chars |
| Application hours | integer 1 to 40 |
| Change request note | 10 to 500 chars |
| Entry minutes | 30 to 2,400, multiple of 30 |
| Entry description | 10 to 600 chars |
| Return note | 3 to 500 chars |
| Profile bio | up to 280 chars |
| Profile skills | up to 12 |
| Paste message (FD) | 1 to 2,000 chars |
| Pledge message (FD) | up to 200 chars |

## Appendix E. CRediT roles (enum order and copy)

| Key | Label | Definition (UI tooltip) |
|---|---|---|
| `conceptualization` | Conceptualization | Ideas; formulating research goals and aims. |
| `data_curation` | Data curation | Managing, cleaning and maintaining research data. |
| `formal_analysis` | Formal analysis | Applying statistical or computational techniques to data. |
| `funding_acquisition` | Funding acquisition | Securing the financial support for the project. |
| `investigation` | Investigation | Conducting the research, collecting data or evidence. |
| `methodology` | Methodology | Designing the methods and models. |
| `project_administration` | Project administration | Managing and coordinating research activity. |
| `resources` | Resources | Providing materials, instruments, samples or tools. |
| `software` | Software | Programming and developing software or code. |
| `supervision` | Supervision | Oversight and mentorship of the research. |
| `validation` | Validation | Verifying that results are reproducible. |
| `visualization` | Visualization | Preparing figures and visual presentation of data. |
| `writing_original_draft` | Writing: original draft | Writing the first draft of the work. |
| `writing_review_editing` | Writing: review & editing | Critical review, commentary and revision. |

Degrees: `lead` (Lead), `equal` (Equal), `supporting` (Supporting).
