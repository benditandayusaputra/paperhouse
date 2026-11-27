# PaperHouse

**Find research roles and prove every contribution.**

PaperHouse gives every campus research project one page for what it needs (assistants, informants, funds, resources) and turns each accepted role into a verified record of contribution: a Research Agreement with CRediT roles, a weekly logbook verified by the project owner, and a portfolio signed with Ed25519 and post-quantum ML-DSA-65 that anyone can check by scanning a QR code.

Team **AICE - Braga** (Universitas Bina Nusantara) for **STACK 2026**, Case 1: Smarter Campus and Learning.

> Status (27 Nov 2026): the core journey (F1 to F6) and admin (F10 to F12) work end to end with real signatures. F7, F8 and F9 are specified and designed; they are built in the Final Day session on 16 Dec 2026.

## Live and demo access

| Environment | URL | Notes |
|---|---|---|
| Production | `https://paperhouse.<domain>` (*set in T3.6*) | Tagged releases (`v*`) |
| Staging | `https://staging-paperhouse.<domain>` (*set in T3.6*) | Every push to `main` |
| Local | http://localhost:3000 | See [Getting started](#getting-started) |

Judges do not need a campus Google account. The sign-in page shows buttons under a "Prototype" divider; each signs in as a synthetic persona:

| Button | Persona | Use it for |
|---|---|---|
| Demo account: student | Nadia Putri, Information Systems, semester 5 | Explore and apply, approve an agreement, logbook, portfolio and QR |
| Demo account: owner | Dr. Rina Kartika, lecturer | Post a need, review applicants, agreement builder, verify logs |
| Demo account: admin | Yusuf Hakim, faculty administrator | Campus domains, users, audit log and CSV export |
| Demo account: both | Fajar Pratama, student research lead | Switching between the student and owner views |

A verifier needs no account at all: open `/verify/nadia-putri-7f3k9q` or scan the QR code on Nadia's portfolio. The 5-minute walkthrough is in [docs/DEMO.md](docs/DEMO.md).

Supported environment: the latest Chrome, Edge, Firefox and Safari, at widths from 390 px (phones) to 1440 px (desktops).

## Documents

| File | What it answers |
|---|---|
| [AGENTS.md](AGENTS.md) | Rules for every AI coding agent (read first) |
| [docs/PRD.md](docs/PRD.md) | What we build and why: users, scope, requirements F1 to F12, acceptance criteria |
| [docs/SPEC.md](docs/SPEC.md) | How we build it: architecture, domain rules, signing, security, testing, deployment |
| [docs/DESIGN.md](docs/DESIGN.md) | Design tokens, components and the screen-to-route map |
| [docs/PLAN.md](docs/PLAN.md) | Tasks, owners, dates, Definition of Done |
| [docs/schema.sql](docs/schema.sql) | Reference data model |
| [docs/TESTPLAN.md](docs/TESTPLAN.md) | Every acceptance criterion mapped to a named test |
| [docs/DEMO.md](docs/DEMO.md) | 5-minute demo script and likely questions |
| [docs/FINAL_DAY.md](docs/FINAL_DAY.md) | Final Day task cards, checks and record |
| [deploy/README.md](deploy/README.md) | Staging and production setup, backups, restore drill |
| [api/openapi.yaml](api/openapi.yaml) | API contract between web and API |
| [design/](design/) | Claude Design export (visual source of truth) |

## Architecture

Next.js web front end and a Go API (Fiber v3, clean architecture) on one PostgreSQL database, behind Caddy on the team server. Sign-in with campus Google accounts (OpenID Connect), short-lived JWT access and rotating refresh tokens in HTTP-only cookies. Details in [docs/SPEC.md](docs/SPEC.md).

## Getting started

Prerequisites: Docker, Node.js 24 LTS, pnpm 12 (`npm install -g pnpm`), Go 1.27 (the `toolchain` line in `go.mod` downloads the exact patch release).

```bash
git clone git@github.com:benditandayusaputra/paperhouse.git
cd paperhouse
make hooks        # installs the commit-msg hook (required)
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
make keygen       # creates local signing keys in apps/api/.keys
make dev          # database in Docker, API and web on this machine
make seed         # synthetic demo data (ANCHOR=2026-12-16 to centre it on a date)
```

Open http://localhost:3000 and use a demo account on the sign-in page. The API answers on http://localhost:8080/api/v1/healthz.

| Command | What it does |
|---|---|
| `make db` | Starts PostgreSQL in Docker on `127.0.0.1:54329` (change with `DB_PORT`) |
| `make api` / `make web` | Runs one side only (the web dev server reloads on save; restart `make api` after Go changes) |
| `make migrate` / `make migrate-down` | Applies all migrations / rolls back the last one |
| `make test` | Go unit tests and Vitest |
| `make test-integration` | Go integration tests against the Docker database |
| `make lint` | `go vet`, ESLint and TypeScript |
| `make gen-api` | Regenerates `apps/web/src/lib/api/schema.d.ts` from `api/openapi.yaml` |
| `make up` / `make down` | Runs the whole stack in containers (the local fallback, SPEC 18.4) |
| `make e2e` | Playwright against a running stack |

Mock mode: `NEXT_PUBLIC_API_MOCK=1 pnpm dev` serves `/api/v1/*` from MSW fixtures (`apps/web/src/mocks`), so screens work without the API.

## Features

| Requirement | What works | Status |
|---|---|---|
| F1 Campus sign-in and roles | Google OpenID Connect for allowlisted campus domains, blocked-domain page, onboarding, student and owner views, rotating sessions, sign out everywhere, profile and privacy settings, demo personas | Done |
| F2 Projects and needs | Three-step posting for assistant, informant, funds and resource needs; public project page; owner home and project list | Done |
| F3 Applications | Explore with filters and skill match, apply with CV, applicant review, shortlist, accept and decline in bulk | Done |
| F4 Research Agreement | Versioned agreements with CRediT roles; change requests; the approved version stays in force while the next is pending; signed on approval | Done |
| F5 Logbook and verification | Weekly entries with evidence, return with a note, verify queue with keyboard shortcuts, undo and bulk verify; editing a verified entry creates a new version | Done |
| F6 Portfolio and QR verification | Choose public entries, sign with Ed25519 and ML-DSA-65, QR code, print view, revoke; public verify page shows Valid, Changed (with the difference), Revoked or Not valid | Done |
| F7 Paste-to-post with the Gemini API | Spec and design ready | Final Day |
| F8 Informant sessions with digital consent | Spec and design ready | Final Day |
| F9 Funding goals | Spec and design ready; always labelled as a simulation | Final Day (simulated) |
| F10 Notifications | In-app bell and page, daily log-due reminder | Done (in-app only) |
| F11 Admin | Campus domains with typed removal, blocked attempts, users with deletion requests, append-only audit log with filters and CSV | Done |
| F12 System states | Empty, loading and error states with codes; 404 and 403 pages | Done |

## Contributing

- Read [AGENTS.md](AGENTS.md) and [docs/PLAN.md](docs/PLAN.md) Section 3.
- AI tools commit and push only when a member asks; the member stays responsible for the change. No AI attribution lines in commits or pull requests (enforced by `.githooks/commit-msg` and the `commit-hygiene` workflow).
- Commit messages: gitmoji plus an imperative English sentence, for example `✨ Add Google sign-in with campus domain allowlist`.

## AI assistance (*kept up to date in every pull request*)

The handbook asks teams to disclose material AI assistance. Every module where an AI tool suggested code is listed here with the member who reviewed, tested and can explain it.

| Area | Tool | How it was used | Reviewed by |
|---|---|---|---|
| Proposal and planning documents | Claude (Anthropic) | Literature search, structure, English editing, first drafts of PRD, SPEC, DESIGN and PLAN; the team checked and decided every item | All members |
| UI design | Claude Design | Screen exploration from the team's brief | Aqsha |
| Paste-to-post (F7, product feature) | Gemini API | Drafts structured need fields; the owner confirms every field | Bendi |

## Third-party resources

| Resource | Used for | Licence |
|---|---|---|
| Next.js, React | Web front end | MIT |
| Tailwind CSS, class-variance-authority, clsx, tailwind-merge | Styling and design tokens | MIT |
| Radix UI, Lucide icons | Accessible primitives (dialogs, menus, switches), icons | MIT, ISC |
| TanStack Query, openapi-fetch, openapi-typescript | Data fetching and the typed API client generated from `api/openapi.yaml` | MIT |
| React Hook Form, Zod | Forms and validation | MIT |
| GSAP with ScrollTrigger | Scroll animations on public pages (off with reduced motion) | GSAP Standard License (no charge) |
| Mock Service Worker | Mock mode and unit test fixtures | MIT |
| Vitest, Testing Library, Playwright, axe-core | Unit, end-to-end and accessibility tests | MIT, Apache 2.0, MPL 2.0 |
| Go standard library (including `crypto/ed25519` and `crypto/mldsa`) | API and signatures | BSD-3-Clause |
| Fiber, pgx, golang-jwt, google/uuid, go-qrcode | HTTP server, PostgreSQL driver, access tokens, IDs, QR codes | MIT, BSD-3-Clause |
| go-oidc, golang.org/x/oauth2, golang-migrate | Google sign-in, migrations | Apache 2.0, BSD-3-Clause, MIT |
| PostgreSQL | Database | PostgreSQL Licence |
| Docker Engine, Caddy, rclone | Containers, HTTPS reverse proxy, off-site backups | Apache 2.0, Apache 2.0, MIT |
| Google Sans, Google Sans Code | Typefaces through `next/font` | SIL Open Font License 1.1 |
| CRediT taxonomy | Contributor role names and definitions | CC BY 4.0 |
| Google sign-in, Gemini API (Final Day), GitHub Actions, GitHub Container Registry | Services | Provider terms |

## Known limitations

- Funding goals (F9, Final Day) are a simulation: no money moves and no bank details are collected. Every funding view says so.
- Notifications are in-app only. The "Email notifications" setting is stored, but emails are not sent.
- All demo data is synthetic. No real student data is used anywhere.
- Account deletion requests are recorded and shown to the admin; the deletion itself is carried out manually by the admin within 30 days.
- The top bar search only works for students (it opens Explore with the query).
- Explore loads at most 500 open needs at a time.
- Uploaded CVs and evidence live on the server disk and are not copied off-site; the database and signing keys are.
- Signatures can be checked by anyone on the verify page; there is no separate offline verifier tool yet. The public keys are at `/api/v1/public/keys`.

## Versions and Final Day (*to be completed on 15 and 16 Dec 2026*)

| Item | Value |
|---|---|
| Starting commit (`final-day-start`) | |
| Final version | |
| Final Day changes | |

## Team and contributions

| Member | Role | Main contributions |
|---|---|---|
| Bendi Tandayu Saputra | Team lead, full-stack | Repository and deployment, authentication and roles, signing and verification, F7 |
| Made Kevin Darmawan | Backend and data | Schema, projects and applications API, agreements and logbook, audit, F8 |
| Aqsha Lathif Imron | UI/UX and frontend | Design system, all screens, F8 and F9 interfaces |
| Jessica Anabella | Research and quality | Survey and interviews, tests and usability, README and demo script, F9 logic |
