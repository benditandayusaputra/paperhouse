# PaperHouse: Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Product | PaperHouse: Find Research Roles and Prove Every Contribution |
| Team | AICE - Braga, Universitas Bina Nusantara |
| Competition | STACK 2026 (GDGoC ITB), Case 1: Smarter Campus and Learning |
| Document status | v1.0, 27 Nov 2026 |
| Companion documents | [SPEC.md](SPEC.md) (technical), [DESIGN.md](DESIGN.md) (UI), [PLAN.md](PLAN.md) (delivery), [../api/openapi.yaml](../api/openapi.yaml) (API contract) |

This PRD says **what** PaperHouse must do and **why**. It does not say how; SPEC.md does. When this file and the code disagree, this file wins until it is changed in a reviewed pull request.

---

## 1. Problem

Research roles on Indonesian campuses are filled through informal channels, so access depends on whom a student already knows, and the work done in those roles is rarely written down. When students later need proof of research experience for a scholarship, an exchange, graduate school, or a job, they have nothing verifiable to show, and lecturers lack a fair way to find and credit capable assistants.

Root causes and our response:

| Problem | Root cause | PaperHouse response | Features |
|---|---|---|---|
| Students cannot find open roles | Roles are announced in private chats and personal networks | One public page per research project listing every need, with skill-based applications | F2, F3 |
| Work leaves no evidence | Agreements are verbal and tasks are never logged | A Research Agreement with CRediT roles, and a weekly log verified by the owner | F4, F5 |
| Outsiders cannot trust the evidence | Certificates are easy to fake and say little about the role | A signed portfolio with a QR verification page | F6 |

Validation status: a student survey and lecturer interviews ran 23 to 29 Nov 2026 to test hypotheses H1 to H4 (see Section 9). Results are added to the proposal on 29 Nov 2026.

## 2. Goals and non-goals

### 2.1 Goals
1. A student can find an open research role, apply with one profile, and see the decision.
2. A project owner can post a need in minutes, screen applicants against stated skills, and agree on roles in writing.
3. Every accepted role produces a weekly, owner-verified record of contribution.
4. A student can share a portfolio that anyone can verify in seconds with a QR code, without an account and without emailing the lecturer.
5. The demo works end to end on a public URL with synthetic data, and also locally as a fallback.

### 2.2 Non-goals (out of scope for the competition)
- Real payments. Funding goals are **simulated**; no money moves, no bank details are collected.
- Deciding authorship. PaperHouse records agreed CRediT roles; authorship stays with the research team.
- Campus SSO beyond Google sign-in, multi-campus tenancy, credit conversion exports.
- Native mobile apps. The web app is responsive down to 390 px.
- Importing real student records. All demo data is synthetic.
- Email delivery. Notifications are in-app only; the email toggle is stored but not sent.

## 3. Users

| User | Type | Need today | Pain point |
|---|---|---|---|
| Undergraduate student | Primary | Research experience and proof of it | Cannot see open roles; work leaves no evidence |
| Project owner (lecturer or student research lead) | Primary | Reliable assistants and informants, found quickly | Applications arrive unscreened; agreements are verbal |
| Verifier (scholarship committee, employer, study program) | Secondary | Trustworthy evidence of research experience | Certificates are easy to fake and say little |
| Supporter (alumni, labs, small sponsors) | Secondary | A clear place to offer funds or equipment | No visibility of what projects need |
| Informant (person interviewed for research) | Secondary, Final Day | Clear consent and the right to withdraw | Data use is rarely explained |
| Admin (faculty staff) | Operational | Control who can sign in; audit verification events | No central record |

Synthetic personas used everywhere (design, seed data, tests):
- **Nadia Putri**, student, Information Systems, semester 5, `nadia.putri@student.demo.ac.id`.
- **Dr. Rina Kartika**, project owner, Lecturer in Information Systems, `rina.kartika@demo.ac.id`.
- **Yusuf Hakim**, admin, Faculty of Computing.
- Other students: Bima Santoso, Clara Wijaya, Dimas Aryanto, Elsa Maharani. Other owners: Fajar Pratama (student research lead), Dr. Hendra Wijaya.
- Campus: "Universitas Demo Nusantara", Faculty of Computing. Domains `demo.ac.id` (staff) and `student.demo.ac.id` (students).

One account can hold both the student and the owner capability ("Both" in onboarding) and switch views from the sidebar. Admin is a separate capability granted by seed or by another admin.

## 4. Main user journey

```
Owner posts project + need (F2)
  -> Student explores needs and applies (F3)
  -> Owner shortlists and accepts (F3)
  -> Owner drafts Research Agreement, student approves (F4)
  -> Every week: student logs work, owner verifies or returns (F5)
  -> Student picks public entries, signs portfolio, shares link and QR (F6)
  -> Verifier scans QR and sees "Valid", "Not valid: changed" or "Not valid: revoked" (F6)
```

The clickable prototype in the design follows this path: D3, C2, C3, C4, D4, D5, C6, C7, D6, C8, A3, A4, A5 (screen codes are defined in [DESIGN.md](DESIGN.md)).

## 5. Release scope and priorities

| Priority | Meaning | Must be done by |
|---|---|---|
| **P0** | Core journey; the product fails without it | Before Final Day (target 6 Dec 2026) |
| **P1** | Polish, states and admin needed for a credible demo and usability tests | 15 Dec 2026 |
| **P2** | Nice to have; build only if time remains | Any time, never blocks P0 |
| **FD** | Reserved for the Final Day build session; **must not be implemented before 16 Dec 2026** | 16 Dec 2026, during the session |

The competition requires teams to arrive with a partially developed prototype and to keep meaningful work for Final Day. F7, F8 and F9 are that work. Their UI design exists already; their code does not get written early.

## 6. Functional requirements

Notation: each requirement has an ID (for example `F3.4`) referenced by SPEC.md, PLAN.md, tests and pull requests. Acceptance criteria use Given / When / Then.

### F1. Campus sign-in and roles (P0)

User stories:
- As a student or lecturer, I sign in with my campus Google account, so I never create a password.
- As an admin, I control which email domains can sign in.
- As a new user, I choose my role, fill my profile, and set privacy before using the app.

Requirements:
- **F1.1** Sign-in uses Google OpenID Connect only. PaperHouse never stores passwords.
- **F1.2** Only verified emails whose domain is on the campus allowlist can create or use an account. Anyone else sees the "Domain not allowed" page (B2), and no account is created.
- **F1.3** Blocked attempts are counted per domain per day for the admin. Names and full emails of blocked people are never stored.
- **F1.4** First sign-in starts onboarding (B3): step 1 role (Student, Project owner, Both), step 2 profile (full name from Google, study program, semester, skills up to 12, short bio up to 280 characters), step 3 privacy (portfolio visibility, acknowledgement that verified entries are signed and later edits create a new version). The acknowledgement is required to finish.
- **F1.5** A user with both capabilities switches between the student view and the owner view from the sidebar. The view is a UI preference; permissions are checked on every API call.
- **F1.6** Sessions use a short-lived access token and a rotating refresh token, both in HTTP-only cookies. "Sign out on all devices" revokes every refresh token of the user.
- **F1.7** Profile and settings (C9): edit profile, skills, privacy toggles (public portfolio, let owners find me, email notifications), see the connected Google account, sign out everywhere, request account deletion.
- **F1.8** Demo sign-in: on staging and demo deployments only, the sign-in page offers one-click demo personas (student, owner, admin) clearly labelled "Demo account". It is disabled by configuration in production.

Acceptance:
- Given an email on `student.demo.ac.id`, when the user completes Google sign-in, then an account is created and onboarding starts.
- Given an email on `gmail.com`, when the user completes Google sign-in, then no account exists afterwards, B2 shows the email they used, and the admin sees one blocked attempt for `gmail.com` without a name.
- Given a student-only user, when they call any owner endpoint, then the API answers 403.

### F2. Projects and needs (P0)

User stories:
- As an owner, I create a project and list what it needs (assistants, informants, funds, resources) on one page.
- As anyone with the link, I see what a project needs, even without signing in.

Requirements:
- **F2.1** A project has: title (5 to 140 characters), abstract (up to 1,500 characters), faculty, study program, start date, end date, status (Draft, Open, Ongoing, Closed).
- **F2.2** A need has a type: **Assistant**, **Informant**, **Funds**, **Resources**. Each type has its own fields:
  - Assistant: role title, CRediT roles offered (1 to 5 of the 14), skills (1 to 10), hours per week (1 to 40), duration in weeks (1 to 52), slots (1 to 20), where (Onsite, Remote, Both), apply-by date, recognition offered (acknowledgement, co-authorship condition, certificate).
  - Informant: who (description), target count (1 to 500), session length in minutes, mode (Online, Onsite, Both). The consent flow is F8.
  - Funds: purpose, target amount in rupiah. The pledge flow is F9. Always labelled "Simulation: no real money moves".
  - Resources: item name, quantity needed, quantity offered.
- **F2.3** Posting uses a 3-step flow (D3): project info, needs, review and publish. A live preview shows the need card exactly as students see it on Explore.
- **F2.4** A project can be published only with at least one need. After publishing, the owner can still edit; applicants receive a notification about changes.
- **F2.5** Every published project has a public page (A2) at `/projects/{slug}` that needs no sign-in and shows a summary box: assistants (slots), informants (open of target), funds (remaining, simulated), resources (offered of needed).
- **F2.6** Owner home (D1) shows counters (open needs, applicants, logs to verify, agreements awaiting) and a to-do list. "My projects" (D2) lists projects in a table or card view with status filters.

Acceptance:
- Given an owner, when they create a project with one Assistant need (type, skills, weekly hours, duration, recognition) and publish, then the need appears on Explore and on the public project page.
- Given a draft project with zero needs, when the owner presses Publish, then the API answers 422 with code `project_has_no_needs`.

### F3. Applications (P0)

User stories:
- As a student, I see needs sorted by how well they match my skills and apply with my profile and a short motivation.
- As an owner, I compare applicants and accept or decline them.

Requirements:
- **F3.1** Explore (C2) lists open needs with filters (type, skill, max hours per week, duration, faculty, onsite or remote), search, and sort by best match (default) or newest. Empty, no-results, loading and error states are required (G2).
- **F3.2** Skill match is a whole percentage computed by the API with the formula in SPEC.md Section 8.3 and shown on cards and applicant lists.
- **F3.3** Apply sheet (C4): profile summary (read-only, link to edit), motivation (required, 30 to 500 characters), hours the student can give (1 to 40), available-from date, preferred days (weekdays, Saturday, Sunday), optional CV (PDF up to 5 MB), and a required consent to share the profile with the owner. The student's email stays hidden from the owner until acceptance.
- **F3.4** Application statuses: Submitted, Shortlisted, Accepted, Declined, Withdrawn. The student can withdraw until a decision. The student sees a timeline per application (C5).
- **F3.5** One active application per student per need. An owner cannot apply to their own project.
- **F3.6** Applicants view (D4): list sorted by match with motivation excerpt, multi-select shortlist or decline, detail panel with skills against the need, availability, CV preview, and "Accept and draft agreement".
- **F3.7** Accepting an applicant fills one slot and creates a Research Agreement draft (F4). When all slots are filled, the need shows as filled and stops accepting applications.

Acceptance:
- Given a student with skills Python and Survey design, when they open Explore, then needs requiring those skills rank higher and show the match percentage.
- Given a submitted application, when the owner accepts it, then the student sees "Accepted" with "Next: review the Research Agreement", and an agreement draft exists for that pair.

### F4. Research Agreement (P0)

User stories:
- As an owner, I write down roles, degree, hours, period and recognition before work starts.
- As a student, I approve the agreement or request a change, and I see the full history.

Requirements:
- **F4.1** An agreement belongs to one accepted application. It has versions. Each version holds: CRediT roles each with a degree (Lead, Equal, Supporting), hours per week, start date, end date, recognition, and a document code such as `PH-AGR-0012`.
- **F4.2** The owner builds a draft (D5) with a live document preview and sends it. Sending counts as the owner's approval of that version.
- **F4.3** The student reviews (C6): approve the version, or request a change with a note (required, 10 to 500 characters). A change request returns the agreement to the owner, who drafts the next version.
- **F4.4** An agreement becomes **Active** only when both sides approved the same version. Any change creates a new version that needs both approvals again. While a new version is pending, the last fully approved version stays in force.
- **F4.5** Every version, approval and change request is kept and visible to both sides ("Version history", "What changed in vN" with old and new values).
- **F4.6** When a version becomes approved by both, the server signs its canonical content (SPEC.md Section 9) and records an audit event.

Acceptance:
- Given a version approved only by the owner, when the student tries to log work, then logging is blocked with "Agreement not active yet".
- Given an active v1, when the owner changes hours from 8 to 6 and sends v2, then v1 stays in force until the student approves v2, and both see v1 and v2 in history.

### F5. Logbook and verification (P0)

User stories:
- As a student, I log what I did each week, tied to a role in my agreement.
- As an owner, I verify each entry or return it with a note.

Requirements:
- **F5.1** An entry holds: date worked, hours (0.5 to 40, step 0.5), one CRediT role from the active agreement, description (10 to 600 characters), optional evidence link (https URL), optional attachment (PDF, CSV, PNG, JPG, MD or TXT, up to 10 MB), and a code such as `PH-REC-0007`.
- **F5.2** One entry per agreement week. The week number is computed from the agreement start date. Logging is due Friday of each week.
- **F5.3** Entry statuses: Draft, Pending (submitted), Verified, Returned. Students can edit Draft and Returned entries and resubmit.
- **F5.4** The owner verifies from a queue (D6), oldest first, with keyboard shortcuts V (verify), R (return), J and K (next, previous). Returning requires a note (3 to 500 characters). A bulk verify action exists for selected entries.
- **F5.5** Verifying signs the entry content (SPEC.md Section 9), stores its hash, and records an audit event.
- **F5.6** A verified entry is never edited in place. Editing it creates a new version with status Pending; the history shows every version. This is how later changes become visible on the verify page.
- **F5.7** **Only the owner of the project verifies.** A student can never verify their own entry, even with the owner capability.
- **F5.8** Logbook view (C7) shows totals (verified hours, counts per status), the entry list newest first, the selected entry detail, and the new-entry form. Empty, loading and error states are required.

Acceptance (both are mandatory security tests):
- Given a student who is also an owner, when they call verify on their own entry, then the API answers 403 `cannot_verify_own_entry`.
- Given a verified entry that is part of a signed portfolio, when its hours change from 6 to 9, then the verify page shows "Not valid", "Changed after signing" and the field diff 6 h to 9 h.

### F6. Portfolio and QR verification (P0)

User stories:
- As a student, I choose which verified entries are public and share one signed link and QR code.
- As a verifier, I scan the QR and immediately see whether the record is genuine and unchanged.

Requirements:
- **F6.1** Portfolios are private by default. Only verified entries can be public. Email addresses and pending or returned entries never appear publicly.
- **F6.2** Portfolio manager (C8): public link toggle and copy, QR code download (PNG and SVG), signature status (Up to date or Needs re-sign) with last signed time, hash and coverage, public entry selection, live preview of exactly what verifiers see, revoke link with confirmation.
- **F6.3** Signing creates a snapshot: the canonical JSON of the public profile fields and selected entries, signed with **Ed25519 and ML-DSA-65** (hybrid). The snapshot is valid only if **both** signatures verify. Re-signing replaces the snapshot and keeps the same link.
- **F6.4** Re-signing is allowed only when every selected entry is Verified.
- **F6.5** Public portfolio (A3) at `/p/{slug}` shows the seal, profile, totals, verified records grouped by project with CRediT roles and degree, and a QR block. A print layout (A3 print, A4 paper) exists at `/p/{slug}/print`.
- **F6.6** The QR code encodes only the verify URL `/verify/{slug}`. It holds no personal data.
- **F6.7** Verify page (A4, A5) at `/verify/{slug}` needs no sign-in and stores nothing about the visitor. It shows one of three results:
  - **Valid record**: both signatures match, the current data equals the snapshot, the link is active.
  - **Not valid: changed after signing**: the current data differs from the snapshot; the page lists what changed (field, old value, new value).
  - **Not valid: revoked**: the student revoked the link; nothing else is shown.
  It also shows technical details: record hash, current hash, signer key fingerprints for both algorithms, signed time, checked time (WIB).
- **F6.8** Revoking turns the link off immediately. Creating a new link later issues a new slug and therefore a new QR code.

Acceptance:
- Given a signed portfolio with six verified entries, when a verifier opens `/verify/{slug}`, then the page says "Valid record" and lists three passed checks.
- Given the same portfolio, when the stored snapshot payload is altered directly in the database, then the page says "Not valid" because a signature fails.
- Given a revoked link, when anyone opens it, then the page says "This link was revoked by the student" and shows no entries.

### F7. Paste-to-post with the Gemini API (FD)

- **F7.1** On a project, the owner pastes a recruitment message (up to 2,000 characters), typically in Indonesian from WhatsApp.
- **F7.2** Before sending text to Gemini, the API removes phone numbers, email addresses and contact lines. Only the remaining text is sent. The call happens only from the Go API.
- **F7.3** Gemini returns structured fields: need type, role title, CRediT roles (with the source phrase), skills, hours per week, duration, slots, apply-by date, start date. Missing fields are left empty with a reason (for example "The message has no hours").
- **F7.4** Every AI-drafted field is marked in purple ("AI-drafted") and must be confirmed by the owner. Publishing is blocked until all required fields are confirmed.
- **Done when**: four of the five sample messages in SPEC.md Appendix C produce a correct draft that the owner can edit.

### F8. Informant sessions with digital consent (FD)

- **F8.1** The owner creates informant sessions (topic, place or online, date and time, slots, consent text version) for an Informant need (E2 owner view).
- **F8.2** The public consent page (E2) explains why, what is recorded, retention, and rights, without time, place or contact.
- **F8.3** After the informant ticks the agreement and presses "I agree", the server records the timestamp and consent version, assigns a code such as `INF-08`, and only then reveals time, place and the owner's contact. The informant receives a private link to come back and withdraw.
- **F8.4** Withdrawing cancels the session seat and schedules deletion of notes within 7 days; the record shows "Withdrawn" with dates.
- **F8.5** The owner sees consent records by code only (never names) and can export CSV.
- **Done when**: an informant sees session details only after consenting, and consent is stored with a timestamp.

### F9. Funding goals with simulated progress (FD)

- **F9.1** The owner creates a funding goal (title, purpose, target in rupiah, open until date) for a Funds need (E3).
- **F9.2** Supporters pledge from the public project page without an account (E3 pledge sheet): amount (presets Rp100.000, Rp250.000, Rp500.000 or other), name or anonymous, supporter type (Alumni, Lab, Small sponsor, Other), optional message (up to 200 characters), and a required acknowledgement that it is a simulation.
- **F9.3** Pledges update the progress bar (pledged, target, percent, remaining, supporters).
- **F9.4** Every view that shows funding carries the label "Simulation: no real money moves". No payment is made and no bank details are asked.
- **Done when**: pledges update the progress bar and every view is labelled as a simulation.

### F10. Notifications (P1)

- **F10.1** In-app notifications for: application status changes, new applicant (owner), agreement version ready, agreement approved or change requested, log due (Wednesday reminder before Friday), entry returned, entry verified and signed, portfolio link revoked, (FD) new consent and new pledge.
- **F10.2** Desktop shows a dropdown from the top bar (G1); mobile shows a full page. "Mark all as read" is available.

### F11. Admin (P1)

- **F11.1** Campus domains (F1 screen): list domains with audience (Students or Staff) and user count, add a domain, remove a domain with typed confirmation. Removing a domain blocks future sign-ins only; verified records and signed portfolio links stay valid.
- **F11.2** Blocked sign-in attempts for the last 7 days, grouped by domain, without names.
- **F11.3** Audit log (F2 screen): append-only list of events (Verified, Returned, Signed, Revoked, Edited, Approved, Consent, Domain changes) with time, actor, subject and hash; filters and CSV export.
- **F11.4** Users list with search and account deletion requests (P2).

### F12. System states (P1)

- **F12.1** Every list has empty, loading (skeleton, respecting reduced motion) and error (with retry and an error code) states as designed in G2.
- **F12.2** 404 and 403 pages as designed in G3.

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| Language | UI copy in English, sentence case, as in the design. Indonesian input (for example WhatsApp messages) is accepted. |
| Accessibility | WCAG 2.2 AA: text contrast at least 4.5:1, visible focus ring, touch targets at least 44 px, every input has a visible label, errors shown with text and icon (never color alone), icon-only buttons have `aria-label`. |
| Responsive | Works at 390 px (mobile), 768 px, 1024 px and 1440 px. Desktop sidebar becomes a bottom tab bar on mobile. Side sheets and modals become bottom sheets on mobile. |
| Performance | API p95 under 300 ms on the team server for list and detail calls; first load of public pages under 2.5 s LCP on 4G. |
| Privacy | Follows the principles of UU No. 27 Tahun 2022 (PDP): clear purpose, minimal data, consent, right to deletion. Store only name, campus email, profile, skills and research records. Never national ID numbers. |
| Security | Every permission checked in the API. Parameterised SQL only. Input validated in the web and again in the API. Rate limits on public endpoints. Secrets never in the repository. |
| Integrity | Hybrid signatures (Ed25519 + ML-DSA-65); a record is valid only if both verify. Audit log is append-only. |
| Availability | Containers restart on failure; a tagged image redeploys in minutes; a local Docker Compose setup is the demo fallback. |
| Data | Demo uses synthetic data only. Dates shown as "28 Oct 2026"; times as "16:42 WIB"; money as "Rp2.700.000". |

## 8. Success metrics (pilot targets from the proposal)

| Outcome | Measure | Target |
|---|---|---|
| Faster staffing | Days from posting a need to an accepted student | Lower than the interview baseline (H2) |
| Documented contribution | Share of log entries verified within 7 days | At least 80% |
| Usable evidence | Portfolios shared through QR or link | At least one per accepted student |
| Student confidence | Self-rated ability to describe one's research role, before and after | Higher mean after the pilot |
| Usability | Think-aloud tasks with 5 students and 2 lecturers (7 to 15 Dec) | At least 80% task completion and SUS above 68 |

## 9. Validation hypotheses (from the proposal)

| ID | Hypothesis | Method | Supported if |
|---|---|---|---|
| H1 | Students who want research experience do not know where open roles are posted | Survey (at least 60 undergraduates, 3 programs) | At least 50% report not knowing where to find roles |
| H2 | Lecturers recruit mainly through WhatsApp or personal networks | Interviews (3 to 5 lecturers) | At least 3 of 5 name these as their main channel |
| H3 | Students who have assisted research hold no written record | Survey | At least 50% of past assistants report no agreement, certificate or log |
| H4 | Lecturers would verify weekly entries if it takes little time | Interviews | At least 3 of 5 accept a weekly check of 5 minutes or less |

## 10. Constraints from the competition handbook

- English is the official language for written submissions, video, README and deck.
- The semifinal video (30 Nov 2026, at most 2 minutes, 1080p) introduces the team, explains problem and solution, shows a user flow or early prototype, and states what is completed and what remains.
- Final Day (16 Dec 2026): teams arrive with a partially developed prototype, do not restart from an empty repository, record the starting commit, and keep 2 to 3 substantive tasks for the session (F7, F8, F9).
- Product package: working prototype with at least one complete core flow, repository access for judges, setup instructions, demo access, third-party and AI assistance references, known limitations, starting and final versions, Final Day changes, and member contributions.
- Material AI assistance must be disclosed in the README; every member must be able to explain their own contribution.
- Demonstrations use authorised or synthetic data only.

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Too few lecturers post at launch | High | High | Onboard 5 to 10 lecturers in person, pre-fill pages, paste-to-post (F7) |
| Lecturers do not verify on time | Medium | High | Weekly reminder, keyboard queue, bulk verify; unverified entries stay pending, never deleted |
| Disputes over roles or credit | Medium | Medium | Versioned agreements approved by both; full history visible to both |
| Inflated or fake entries | Low | High | Only the owner verifies; snapshots signed; links revocable |
| Server outage during judging | Low | High | Restart policies, tagged images, local Docker Compose fallback |
| Google sign-in unavailable for judges | Medium | High | Demo sign-in personas on the demo deployment (F1.8) |

## 12. Open questions

| # | Question | Owner | Needed by |
|---|---|---|---|
| Q1 | Production subdomain name on the team server | Bendi | 28 Nov 2026 |
| Q2 | Which real campus domain to allow for usability testers (for example the team's own campus domain) | Bendi | 6 Dec 2026 |
| Q3 | Survey and interview results for H1 to H4 | Jessica | 29 Nov 2026 |

## 13. Glossary

| Term | Meaning |
|---|---|
| Project | A research project run by an owner. Has one public page. |
| Need | Something a project needs: Assistant, Informant, Funds or Resources. |
| Owner | Lecturer or student research lead who runs a project and verifies logs. |
| CRediT | Contributor Roles Taxonomy (ANSI/NISO Z39.104-2022), 14 roles such as Investigation or Data curation. |
| Degree | How much of a CRediT role a person does: Lead, Equal or Supporting. |
| Research Agreement | Versioned document listing roles with degree, hours, period and recognition, approved by both sides. |
| Entry | One weekly logbook record. |
| Snapshot | The canonical JSON of a portfolio at signing time, signed with Ed25519 and ML-DSA-65. |
| Verify page | Public page that checks a snapshot and reports Valid, Changed or Revoked. |
| WIB | Western Indonesia Time, UTC+7. |
