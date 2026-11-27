# PaperHouse

**Find research roles and prove every contribution.**

PaperHouse gives every campus research project one page for what it needs (assistants, informants, funds, resources) and turns each accepted role into a verified record of contribution: a Research Agreement with CRediT roles, a weekly logbook verified by the project owner, and a portfolio signed with Ed25519 and post-quantum ML-DSA-65 that anyone can check by scanning a QR code.

Team **AICE - Braga** (Universitas Bina Nusantara) for **STACK 2026**, Case 1: Smarter Campus and Learning.

> Status (27 Nov 2026): planning documents and design are in place; code starts with Phase P0 in [docs/PLAN.md](docs/PLAN.md). Sections marked *to be completed* are filled in during the build.

## Documents

| File | What it answers |
|---|---|
| [AGENTS.md](AGENTS.md) | Rules for every AI coding agent (read first) |
| [docs/PRD.md](docs/PRD.md) | What we build and why: users, scope, requirements F1 to F12, acceptance criteria |
| [docs/SPEC.md](docs/SPEC.md) | How we build it: architecture, domain rules, signing, security, testing, deployment |
| [docs/DESIGN.md](docs/DESIGN.md) | Design tokens, components and the screen-to-route map |
| [docs/PLAN.md](docs/PLAN.md) | Tasks, owners, dates, Definition of Done |
| [docs/schema.sql](docs/schema.sql) | Reference data model |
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
make keygen       # creates local signing keys in apps/api/.keys (from T1.9)
make dev          # database in Docker, API and web on this machine
make seed         # synthetic demo data (from T1.8)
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

## Demo access (*to be completed in T3.8*)

| Persona | Use it for |
|---|---|
| Demo account: student (Nadia Putri) | Explore, apply, agreement, logbook, portfolio |
| Demo account: owner (Dr. Rina Kartika) | Post a need, applicants, agreement builder, verify logs |
| Demo account: admin (Yusuf Hakim) | Campus domains, audit log |

All demo data is synthetic.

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

## Third-party resources (*to be completed in T3.8*)

Open source: Next.js, Tailwind CSS, Zod, Fiber, pgx, golang-jwt, golang-migrate, go-qrcode (MIT); Go (BSD-3-Clause); go-oidc, Google Gen AI Go SDK, Playwright, Docker Engine, Caddy (Apache 2.0); PostgreSQL (PostgreSQL Licence). Reference data: CRediT taxonomy (CC BY 4.0). Services: Gemini API, Google sign-in, GitHub Actions.

## Known limitations (*to be completed*)

- Funding goals are a simulation: no money moves and no bank details are collected.
- Notifications are in-app only; email is not sent.
- Demo data is synthetic.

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
