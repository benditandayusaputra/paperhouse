# PaperHouse: Delivery Plan

| Field | Value |
|---|---|
| Plan status | v1.0, 27 Nov 2026 |
| Today | Friday 27 Nov 2026. Repository is empty except these documents. |
| Hard dates | Semifinal submission (proposal PDF + video) **30 Nov 2026 23:59 WIB**. Top 10 announcement 7 Dec. Usability tests 7 to 15 Dec. **Final Day 16 Dec 2026**. |
| Reads with | [PRD.md](PRD.md), [SPEC.md](SPEC.md), [DESIGN.md](DESIGN.md), [../AGENTS.md](../AGENTS.md) |

Every task has an ID (`T1.3`), one owner, one reviewer, dependencies, the PRD requirements it covers, and a "Done when" list. Put the task ID in the branch name and pull request title. A task is not done until its Definition of Done (Section 3) holds.

---

## 1. Team and ownership

| Member | Role | Owns | Reviews |
|---|---|---|---|
| Bendi Tandayu Saputra | Team lead, full-stack | Repository, CI/CD, deployment, authentication and roles, signing, portfolio and verification API, admin domains, F7 (FD) | Kevin's API work; every security-sensitive change |
| Made Kevin Darmawan | Backend and data | Schema and migrations, projects and needs API, applications API, agreement versioning, logbook and verification API, audit log, F8 API (FD) | Bendi's API work |
| Aqsha Lathif Imron | UI/UX and frontend | Design tokens, component library, every screen, F8 and F9 interfaces (FD) | Jessica's web tests |
| Jessica Anabella | Research and quality | Survey and interviews, test scenarios, Playwright journeys, usability tests, README, demo script, video script, F9 funding logic (FD) | Aqsha's screens against DESIGN.md |

Everyone must be able to explain their own modules to judges (handbook rule). Section 9 lists what each person must be ready to explain.

Daily sync: 15 minutes at 20:00 WIB (each person: done, next, blocked). Bendi works office hours on weekdays, so reviews for Bendi land in the evening; plan merges accordingly.

## 2. Timeline at a glance

| Phase | Dates | Goal | Exit criteria |
|---|---|---|---|
| **P0 Bootstrap** | Fri 27 Nov | Repo, CI, staging, tokens, migration 1 | `main` protected, CI green, staging URL answers, design tokens in place |
| **P1 Sprint 1 + video** | 27 to 30 Nov | F1 to F3 working on staging; F4 to F6 screens with mock data; semifinal video and proposal submitted | J1 and J2 pass on staging; video uploaded; proposal with survey results submitted before 23:59 WIB on 30 Nov |
| **P2 Sprint 2** | 1 to 6 Dec | F4, F5, F6 working end to end with real signatures | J1 to J7 and the SPEC 9.5 security tests pass in CI |
| **P3 Improvement** | 7 to 15 Dec | Usability tests, fixes, P1 items, production, README, deck, Final Day preparation | SUS and completion measured; production tagged `v1.0.0`; tag `final-day-start` pushed on 15 Dec |
| **P4 Final Day** | 16 Dec | Build F7, F8, F9 in the session, present | Flags on in production, README "Final Day changes" written, deck submitted |

If the team is not in the Top 10 on 7 Dec, continue P3 at a lighter pace; the product remains a portfolio piece.

## 3. Ways of working

### 3.1 Branches, commits, pull requests
- `main` is protected: pull request required, 1 approval from the reviewer in Section 1, CI must pass, no force pushes.
- Branch names: `feat/T1.3-projects-api`, `fix/T2.4-queue-shortcuts`, `docs/T0.1-plan`.
- **Humans commit and push. AI tools never run `git commit`, `git push`, `git tag`, `git merge` or `git rebase`.** This is enforced three ways: `.claude/settings.json` denies those commands for Claude Code, `.githooks/commit-msg` rejects AI attribution lines, and `commit-hygiene.yml` fails the pull request if any slipped through. Run `make hooks` (or `git config core.hooksPath .githooks`) once after cloning.
- Commit messages: gitmoji, then an imperative English sentence about the real change. No task-number-only messages, no AI trailers, no em dashes.
  - `✨ Add Google sign-in with campus domain allowlist`
  - `🐛 Keep the active agreement version while v3 is pending`
  - `✅ Cover editing a verified entry that is already signed`
  - `💄 Match the logbook record card to the design`
  - `🔒 Reject verify requests from the entry's own student`
  - `📝 Document demo accounts in the README`
- Squash merge. The person merging writes the squash message by hand following the same rule.
- Pull request template (`.github/pull_request_template.md`, created in T0.2): task ID, PRD IDs, what changed, screenshots at 1440 px and 390 px for UI, tests added, "AI-assisted modules" line for the README table, checklist from Section 3.2.

### 3.2 Definition of Done (every task)
1. Matches PRD acceptance criteria and SPEC rules for the listed requirement IDs.
2. API changes are in `api/openapi.yaml` first; `pnpm gen:api` produces no diff.
3. Tests added at the right level (SPEC Section 17); CI green.
4. UI matches the `.dc.html` at 1440 px and 390 px, uses only tokens and shared components, all listed states exist (DESIGN Section 6).
5. Keyboard and screen reader basics checked (DESIGN Section 9).
6. No secrets, no real personal data, no em dashes in copy, no AI attribution anywhere.
7. Reviewer approved; the author can explain every line.
8. If AI helped write it, the module is added to the README "AI assistance" table in the same PR.

### 3.3 Using AI assistants (Claude, Codex, Gemini, Cursor, Copilot)
AI tools may write code. The member who owns the task stays responsible. Start every AI session with this prompt and adjust the task ID:

```
Read AGENTS.md first and follow it strictly. Then read docs/PRD.md, docs/SPEC.md,
docs/DESIGN.md and the task below from docs/PLAN.md. Work only on this task.
Task: T2.3 (logbook and verification API).
Before coding, list the files you will create or change and the tests you will add.
Do not run git commit, git push or any command that changes git history.
When finished, print a summary and a suggested gitmoji commit message for me to use.
```

For UI tasks add: "The design for this screen is design/claude-design/project/<FILE>.dc.html. Match how it looks using our components in apps/web/src/components and the tokens in apps/web/src/styles/globals.css. Do not copy the .dc.html markup."

Never paste secrets, `.env` files or real student data into an AI tool.

---

## 4. Phase P0: Bootstrap (Fri 27 Nov)

| ID | Task | Owner | Reviewer | Depends | Req | Done when |
|---|---|---|---|---|---|---|
| T0.1 | Commit these documents as the first commit; enable branch protection on `main`; add the three teammates as collaborators; run `make hooks` locally (after T0.2) | Bendi | Kevin | | | `main` has the docs; protection on; everyone cloned |
| T0.2 | Monorepo scaffold: pnpm workspace; `apps/web` (Next.js App Router, TypeScript strict, Tailwind v4, ESLint, Prettier, Vitest); `apps/api` (Go 1.27 module, Fiber v3, config from env, slog, `/healthz`, `/readyz`, `/config`); `docker-compose.yml` (db, api, web); `Makefile` targets (SPEC 18.5); `.env.example` files; PR template | Bendi | Kevin | T0.1 | | `make dev` starts everything locally; `curl localhost:8080/api/v1/healthz` is 200; web shows a placeholder page |
| T0.3 | Migration `000001_init` from `docs/schema.sql` Part 1; `api migrate up/down`; pgxpool; `TxManager`; integration test harness that runs against a real Postgres | Kevin | Bendi | T0.2 | | `make migrate` works; one integration test proves the audit trigger blocks UPDATE |
| T0.4 | CI (`ci.yml`, `commit-hygiene.yml`); Dockerfiles; GHCR images; `deploy/compose.staging.yml`; Caddy snippet on the server; `deploy-staging.yml` | Bendi | Kevin | T0.2 | | Push to `main` deploys to `https://staging-paperhouse.<domain>`; CI green |
| T0.5 | Design foundation: tokens in `globals.css`, fonts, Lucide; primitives Button, IconButton, Input, Textarea, Field, Badge, Chip, Card, Avatar, Skeleton, Alert, EmptyState, ErrorState; layout Sidebar, TopBar, TabBar, PubBar, AppShell; `/dev/components` catalog | Aqsha | Jessica | T0.2 | DESIGN 2 to 5 | Catalog page matches `Main.dc.html` sections 01 to 09 at a glance |
| T0.6 | API client generation (`gen:api`), `openapi-fetch` client with CSRF and refresh handling, TanStack Query provider, MSW with fixtures from the seed personas | Bendi | Aqsha | T0.2 | SPEC 5.4, 5.7 | `NEXT_PUBLIC_API_MOCK=1 pnpm dev` serves `/me` from MSW |
| T0.7 | Test plan: map every PRD acceptance criterion and SPEC 9.5 test to a test name; Playwright skeleton with a `signInAs(persona)` helper using demo login | Jessica | Aqsha | T0.2 | PRD 6 | `docs/TESTPLAN.md` (short table) merged; one smoke e2e runs in CI |

## 5. Phase P1: Sprint 1 and semifinal (27 to 30 Nov)

Goal: the core journey up to "Applied and accepted" works for real on staging (F1 to F3). The screens for agreement, logbook and portfolio exist with mock data so the video can show the full path honestly labelled.

| ID | Task | Owner | Reviewer | Depends | Req | Done when |
|---|---|---|---|---|---|---|
| T1.1 | Auth: OIDC start and callback with PKCE, domain allowlist, blocked attempts (cookie `ph_blocked`), sessions with rotating refresh, cookies, CSRF middleware, demo login, `/me`, `/me/onboarding`, `/me/view`, capability middleware | Bendi | Kevin | T0.3 | F1.1 to F1.6, F1.8 | Gmail account lands on B2 with no user row; campus account lands on onboarding; demo personas work; unit tests for token rotation and reuse detection |
| T1.2 | Screens B1, B2, B3 (3 steps) wired to the API | Aqsha | Jessica | T0.5, T0.6, T1.1 | F1.4 | Onboarding completes for a new user and lands on the right home |
| T1.3 | Projects and needs API: create, edit, publish, status, needs per type with validation, public project endpoint, owner dashboard counters, `/reference/*` | Kevin | Bendi | T0.3 | F2 | Integration tests for publish without needs (422) and each need type's required fields |
| T1.4 | Screens D3 (3 steps with live preview), D2, D1, A2 with `ProjectBody` | Aqsha | Jessica | T0.5, T1.3 | F2.3 to F2.6 | J1 passes |
| T1.5 | Explore with filters and skill match (SPEC 8.3), student project detail, applications (apply, withdraw, list), owner applicants list, detail, decision, bulk decision, accept creates agreement draft v1; file upload for CV | Kevin | Bendi | T1.3 | F3 | Unit tests for match formula; integration test for unique active application and `cannot_apply_own_project` |
| T1.6 | Screens C2 (with G2 states), C3, C4 sheet, C5, D4 | Aqsha | Jessica | T1.5 | F3 | J2 passes; accept from D4 shows the student "Accepted" |
| T1.7 | Mock-mode screens for the rest of the path: D5, C6, C7, D6, C8, A3, A4, A5 using MSW fixtures and the shared components (no API yet) | Aqsha | Jessica | T0.6 | F4 to F6 UI | The prototype path in DESIGN Section 7 is clickable locally in mock mode |
| T1.8 | Seed v1: domains, personas, projects, needs, applications (SPEC 16) with `-anchor` | Kevin | Bendi | T1.3, T1.5 | | `make seed` gives the D2 and D4 data |
| T1.9 | Canonical JSON (RFC 8785 test vectors), hybrid signer, `cmd/keygen`, `signing_keys` bootstrap, `/public/keys` | Bendi | Kevin | T0.3 | SPEC 9.1, 9.2 | Unit tests: sign and verify both; altered byte fails; one-algorithm-only signature fails |
| T1.10 | Proposal: insert survey and interview results (H1 to H4) into Sections 2.1, 2.2 and 6.1, replace yellow placeholders, export PDF, check 10 content pages, attach signed declaration | Jessica (data), Bendi (doc) | Kevin | survey closes 29 Nov | | PDF ready by 30 Nov 18:00 WIB |
| T1.11 | Semifinal video (Section 6) | Jessica (script, edit), Bendi (narration and recording) | Aqsha | T1.4, T1.6, T1.7 | | 1080p, at most 2:00, English narration or subtitles, uploaded and linked by 30 Nov 21:00 WIB |
| T1.12 | Submit proposal and video on the official form; keep the receipt and a backup of the exact files | Bendi | Jessica | T1.10, T1.11 | | Receipt saved in the team drive before 23:59 WIB |

## 6. Semifinal video storyboard (at most 2 minutes)

Handbook: introduce the team, explain the problem and solution, show a user flow or early prototype, state what is completed and what remains. Record at 1920x1080, English narration with English subtitles burned in.

| Time | Scene | Shows |
|---|---|---|
| 0:00 to 0:10 | Team | Names and roles over the landing page (A1) |
| 0:10 to 0:30 | Problem | Two survey numbers (H1, H3) and one quote, over simple text slides |
| 0:30 to 0:45 | Solution in one line | "One page for every research need, and a signed record of every contribution." Seal animation from A1 |
| 0:45 to 1:05 | Owner posts a need (staging, real) | D3 live preview, publish, public page A2 |
| 1:05 to 1:20 | Student applies (staging, real) | C2 match percent, C4 apply, D4 accept |
| 1:20 to 1:40 | Agreement, logbook, portfolio (local, **mock data label on screen**) | C6 approve, D6 verify, C8 sign, A4 valid, A5 changed |
| 1:40 to 1:55 | Status | "Done: sign-in, posting, applying, design system and every screen designed. Next: agreements, logbook and signing (1 to 6 Dec), usability tests. Final Day: paste-to-post, consent, funding." |
| 1:55 to 2:00 | Close | Logo, team name, STACK 2026 |

## 7. Phase P2: Sprint 2 (1 to 6 Dec)

| ID | Task | Owner | Reviewer | Depends | Req | Done when |
|---|---|---|---|---|---|---|
| T2.1 | Agreements API: draft upsert (v1 prefilled), send, approve, request change, active and pending version logic, diff, signing on approval, notifications | Kevin | Bendi | T1.5, T1.9 | F4 | Integration tests for F4.4 (v1 stays in force while v2 pending) and version conflicts |
| T2.2 | Screens D5 and C6 on the real API with `AgreementDocument`, version history, change table | Aqsha | Jessica | T2.1 | F4.2, F4.3, F4.5 | J3 passes |
| T2.3 | Logbook API: create, edit (new version when verified), submit, delete draft, week maths, verify, return, bulk verify, queue, entry signing, immutability trigger, audit events, notifications | Kevin | Bendi | T2.1, T1.9 | F5 | Tests `TestVerify_F5_7_CannotVerifyOwnEntry` and the edit-after-verify version test pass |
| T2.4 | Screens C7 and D6 (with toast Undo, keyboard shortcuts, return note, G2 states) on the real API | Aqsha | Jessica | T2.3 | F5.4, F5.8 | J4 passes |
| T2.5 | Portfolio API: public entries, sign, revoke, QR PNG and SVG, public portfolio, verify with diff, signature status | Bendi | Kevin | T2.3 | F6 | All SPEC 9.5 tests pass |
| T2.6 | Screens C8 (revoke dialog), A3, A3 print, A4, A5 on the real API | Aqsha | Jessica | T2.5 | F6.2, F6.5, F6.7 | J5, J6, J7 pass at 1440 and 390 |
| T2.7 | Seed v2: agreement PH-AGR-0012 v1 and v2, entries weeks 1 to 8 with statuses, signed portfolio; anchor date so the demo is live | Bendi | Kevin | T2.1, T2.3, T2.5 | SPEC 16 | Fresh `make seed` reproduces the design's C7 and C8 states |
| T2.8 | End-to-end suite J1 to J7 + axe checks in CI; flaky-test policy (retry once, then fix) | Jessica | Aqsha | T2.2, T2.4, T2.6 | SPEC 17 | Green on `main` for two consecutive runs |
| T2.9 | Notifications API, daily `log_due` job, bell dropdown and `/notifications` page | Kevin (API), Aqsha (UI) | Bendi | T2.3 | F10 | Returned entry shows a notification within one request cycle |

## 8. Phase P3: Improvement (7 to 15 Dec)

| ID | Task | Owner | Reviewer | Depends | Req | Done when |
|---|---|---|---|---|---|---|
| T3.1 | Usability tests: 5 students, 2 lecturers, 3 think-aloud tasks (post a need; apply and accept; log, verify, share), SUS questionnaire, consent form for testers; findings as GitHub issues with severity | Jessica | Bendi | P2 done | PRD 8 | Results table (completion, SUS mean) in `docs/USABILITY.md` by 12 Dec |
| T3.2 | Fix all severity-high usability issues | Owner of each screen | Pair | T3.1 | | Issues closed by 14 Dec |
| T3.3 | Admin: domains (add, remove with typed confirm), blocked attempts, users list | Bendi | Kevin | P2 | F11.1, F11.2, F11.4 | Removing a domain blocks sign-in but `/verify` of existing links stays valid (test) |
| T3.4 | Audit log list, filters, CSV export | Kevin | Bendi | P2 | F11.3 | CSV matches the filtered list |
| T3.5 | States and polish: every G2 and G3 state, 390 px pass on all screens, axe clean, reduced motion | Aqsha | Jessica | P2 | F12 | Checklist in DESIGN Section 9 ticked per screen |
| T3.6 | Production: `compose.production.yml`, secrets on server, Google OAuth redirect URIs, backups with off-server copy, restore drill, tag `v1.0.0` | Bendi | Kevin | P2 | SPEC 18 | `https://paperhouse.<domain>` live; one backup restored into a scratch database |
| T3.7 | Local fallback rehearsal on two laptops (Bendi, Kevin): clone, `.env`, keys, `docker compose up`, seed, demo login, run the demo script offline | Bendi, Kevin | Jessica | T3.6 | SPEC 18.4 | Both laptops run the full demo without internet except Google Fonts fallback |
| T3.8 | README complete (Section 10), demo script (5 minutes), presentation deck draft | Jessica | Bendi | P2 | Handbook | Reviewed by all four |
| T3.9 | Final Day preparation: one task card per FD feature (steps, files, tests, owner, fallback cut line) in `docs/FINAL_DAY.md`; check `GEMINI_API_KEY` works with a one-line call from the server; feature flags default off | Bendi | All | P2 | PRD 5 | Cards reviewed; no FD code exists in the repo |
| T3.10 | Freeze: merge only fixes after 15 Dec 18:00 WIB; push tag `final-day-start` at 23:00 WIB and write its hash in `docs/FINAL_DAY.md` | Bendi | Kevin | all above | Handbook | Tag exists on `main` |

## 9. Phase P4: Final Day (16 Dec)

Handbook flow: check in and record the starting commit, show the feature list and completion plan, build, progress checks (members explain contributions), stop at cutoff, record final version and changes in the README, submit product and deck, pitch.

| ID | Task | Owner | Support | Done when (proposal 5.4) |
|---|---|---|---|---|
| FD1 | F7 Paste-to-post: migration `000002_paste_drafts`, redaction, Gemini client with response schema, endpoint, E1 screen with AI-drafted fields and confirm flow, fixtures from SPEC Appendix C | Bendi | Kevin (API), Aqsha (E1 UI) | 4 of 5 sample messages produce a correct editable draft |
| FD2 | F8 Informant sessions and consent: migration `000003_informant_consent`, owner sessions, public consent page, receipt and withdraw, consent records and CSV, E2 screens | Kevin | Jessica (API), Aqsha (UI) | Details shown only after consent; consent stored with timestamp |
| FD3 | F9 Funding goals: migration `000004_funding`, goals, pledges with simulation acknowledgement, progress maths, E3 owner and pledge sheet, simulation label everywhere | Jessica (logic) | Aqsha (UI), Bendi (review) | Pledges update the bar; every view labelled simulation |
| FD4 | Turn flags on in production, deploy tag `v1.1.0`, update README "Final Day changes" and member contributions, submit package and deck | Bendi | Jessica | Before cutoff |

Rules for the day:
- Each FD task is independent; an unfinished one is left behind its flag and never blocks the demo of the core journey.
- Cut line per task (decide at check-in): F7 without the Gemini retry; F8 without CSV export; F9 without the owner supporters table.
- Every member commits their own work from their own account.

What each member must be ready to explain:
- **Bendi**: OIDC flow and why no passwords; cookies and CSRF; hybrid Ed25519 + ML-DSA-65 and why both must verify; canonical JSON; verify algorithm and diff; deployment and fallback; F7 redaction and confirmation.
- **Kevin**: schema and why verified versions are immutable (trigger); agreement versioning and the "previous version stays in force" rule; week maths; verify queue; audit append-only; F8 consent data model.
- **Aqsha**: design tokens and component library; how a `.dc.html` became a React screen; accessibility choices; mobile patterns (bottom sheets, tab bar); F8 and F9 screens.
- **Jessica**: survey method and results; test plan and the two mandatory security tests; usability results and what changed; F9 progress logic and simulation safeguards.

## 10. README contents (T3.8)

1. What PaperHouse is (two sentences) and the problem it solves.
2. Live URLs (production, staging) and **demo access**: demo persona buttons on the sign-in page, which persona to use for which flow.
3. Local setup: prerequisites (Docker, Node 24, pnpm, Go 1.27), `.env` from examples, `make keygen`, `make dev`, `make seed`.
4. Supported environment: latest Chrome, Edge, Firefox, Safari; widths 390 to 1440.
5. Architecture summary and links to `docs/`.
6. Feature list with status (done, partial, simulated, Final Day).
7. Known limitations and simulated parts (funding is simulated; emails not sent; synthetic data).
8. Third-party resources and licences (match the proposal Section 7.1).
9. **AI assistance**: tools used and the modules where AI suggested code, each reviewed and tested by the named member.
10. Versions: `final-day-start` hash, final tag, and "Final Day changes".
11. Member contributions table.

## 11. Risks to this plan

| Risk | Signal | Response |
|---|---|---|
| Sprint 1 slips (repo started 27 Nov, not 23 Nov) | J2 not green on 29 Nov 18:00 | Video shows F3 from mock mode with the label; keep F1 and F2 real |
| Google OAuth consent screen review | Sign-in blocked for non-test users | Keep the app in testing mode with team and tester emails added; demo login for judges |
| `crypto/mldsa` API differs from expectations | T1.9 blocked | Read `go doc crypto/mldsa`; if absent in the installed Go, upgrade the toolchain in `go.mod` (`toolchain` line); never use an unreviewed third-party ML-DSA |
| Bendi's weekday availability | Reviews pile up | Kevin reviews non-security API work; Bendi batches security reviews at 20:00 |
| Survey sample too small | Fewer than 60 students by 29 Nov | Report the real numbers honestly with the threshold; do not inflate |
| Server problems near judging | Health checks failing | Local fallback (T3.7) |
