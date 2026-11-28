# PaperHouse: Design Implementation Guide

| Field | Value |
|---|---|
| Design source | Claude Design canvas "PaperHouse UI", exported to [../design/claude-design/project](../design/claude-design/project) (90 files) |
| Live canvas | https://claude.ai/artifact/GuuEs92w4vdwGMa1FZJbBd (team access) |
| Reads with | [PRD.md](PRD.md), [SPEC.md](SPEC.md) Section 5 (routes) |

This guide turns the design into code. **Match how it looks, using this codebase's own components and conventions**: never paste the `.dc.html` markup into the app. Read the `.dc.html` file of a screen for layout, spacing and copy, then build it from the components in Section 4 with the tokens in Section 2.

---

## 1. How to read the design files

- Each `*.dc.html` file is one artboard. The visible markup is inside `<x-dc> ... </x-dc>`. Dynamic parts are `{{ name }}` holes filled by the `renderVals()` script at the bottom of the file; read that script to see every state (for example `view: "error"`).
- `<dc-import name="Sidebar" role="owner" active="verify">` means "render the Sidebar component with these props". Components: `Sidebar`, `TopBar`, `TabBar`, `PubBar`, `ProjectBody`, `AgreementDoc`, `NotifList`.
- Files ending in `_m` are the 390 px mobile versions. Files like `C4_Apply_done` or `G2_Explore_error` only re-render a parent with a different `view`.
- `canvas.json` lists every artboard with its title, page and size.
- Class names in the markup (`card-flat`, `badge b-verified`, `seal`, `t-h2`) come from a shared stylesheet that is not in the export. Section 2 and Section 3 give every value you need; if something is missing, open the live canvas and inspect it.
- `Main.dc.html` is the design system sheet: read it first.
- Copy in the design is final English copy. Use it word for word unless Section 8 says otherwise. Mock data in the design matches the seed data (SPEC.md Section 16).

## 2. Tokens

Put these in `apps/web/src/styles/globals.css` with Tailwind v4 `@theme`. Use only these tokens; no raw hex values in components.

```css
@import "tailwindcss";

@theme {
  /* Brand */
  --color-ink-navy: #021B57;      /* headings, sidebar */
  --color-paper-blue: #014CD8;    /* actions, focus, links, the one accent per screen */
  --color-blue-50: #EEF4FE;       /* selected rows */
  --color-blue-100: #DCE8FD;      /* info panels */
  --color-mist: #859AC9;          /* icons on navy */

  /* Neutrals */
  --color-surface: #FFFFFF;
  --color-canvas: #F7F8FA;
  --color-border: #DADCE0;
  --color-text: #202124;          /* 16.1:1 on white */
  --color-text-muted: #5F6368;    /* 6.3:1 on white */

  /* Status (badges, seals and alerts only) */
  --color-verified: #137333;  --color-verified-bg: #E6F4EA;
  --color-pending: #995200;   --color-pending-bg: #FEF7E0;
  --color-returned: #C5221F;  --color-returned-bg: #FCE8E6;
  --color-draft: #5F6368;     --color-draft-bg: #F1F3F4;
  --color-ai: #9334E6;        --color-ai-bg: #F3E8FD;      /* Gemini-drafted fields only (FD) */

  /* Type */
  --font-sans: "Google Sans", "Inter", system-ui, sans-serif;
  --font-mono: "Google Sans Code", ui-monospace, monospace;

  /* Radius */
  --radius-control: 8px;    /* inputs, buttons */
  --radius-card: 12px;      /* cards */
  --radius-sheet: 16px;     /* sheets, modals */
  --radius-full: 9999px;    /* chips */

  /* Elevation: two levels, tinted Ink Navy */
  --shadow-card: 0 1px 2px rgb(2 27 87 / 0.06), 0 1px 3px rgb(2 27 87 / 0.08);
  --shadow-modal: 0 8px 24px rgb(2 27 87 / 0.14);
}
```

Typography scale (Google Sans, sentence case everywhere):

| Token | Size / line height | Weight | Example |
|---|---|---|---|
| `display` | 40 / 48 | 600 | Prove every contribution |
| `h1` | 32 / 40 | 600 | Mapping student commuting patterns |
| `h2` | 24 / 32 | 600 | Research assistant, data collection |
| `h3` | 18 / 26 | 600 | This week |
| `body` | 16 / 24 | 400 | Only verified entries appear on your public portfolio. |
| `body-sm` | 14 / 20 | 400 | 6 h/week · 8 weeks · 2 slots open |
| `caption` | 12 / 16 | 500 | Signed 28 Oct 2026 |
| `mono` | 13 / 20 | 400 | sha256 a3f9...c21e · PH-REC-0007 |
| `overline` | 12 / 16 | 500, letter-spacing 0.06em | section numbers |

Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64 px (Tailwind `1, 2, 3, 4, 6, 8, 12, 16`).

Grid: desktop 12 columns, content max width 1200 px, gutters 24 px, sidebar 248 px, top bar 64 px. Mobile: 4 columns, 16 px margins, 390 px frame, bottom tab bar 64 px. Touch targets at least 44 px.

Icons: Lucide, stroke 1.75, 20 px in UI, 16 px in chips. Always paired with text or given an `aria-label`. Icon names used by the design: `house, search, send, handshake, notebook-pen, badge-check, user, folder-open, user-check, circle-check, message-square-text, piggy-bank, layout-dashboard, globe, users, history, menu, clock, rotate-ccw, file-pen, sparkles, triangle-alert, signature, ban, circle-x, lock, file-question, bookmark, qr-code, share-2, copy, download, upload, paperclip, calendar, filter, x, chevron-right, chevron-left, plus, trash-2, eye, external-link`.

## 3. Component rules from the design system sheet

| Element | Rules |
|---|---|
| Buttons | Height 40 desktop, 48 mobile; small 32; icon button 40. Variants: **Primary** (Paper Blue fill, white text), **Secondary** (white, border, Paper Blue text), **Tertiary** (text only, Paper Blue), **Destructive** (Returned red). States: default, hover, focus (2 px Paper Blue ring with 2 px white offset), disabled, error (shows "Could not submit" style text under), loading (spinner, label kept). |
| Inputs | Visible label above every input; helper text below; character counter `112 / 500` for text areas; error text with an icon, never colour alone (for example "Enter between 1 and 40 hours"); disabled; loading ("Loading your profile"). Types: text, textarea, select, date, number with unit suffix (`6 h`), skill chips input, file drop zone ("Choose a file or drop it here. PDF, CSV or PNG, up to 10 MB."), toggle switch, checkbox, radio, segmented choice (Onsite, Remote). |
| Badges | Every status badge has an icon and text: Verified (`badge-check`), Pending (`clock`), Returned (`rotate-ccw`), Draft (`file-pen`), Active (`handshake`), Ended, Not valid (`circle-x`), Revoked (`ban`), AI-drafted (`sparkles`, purple), Final Day. |
| Need type chips | Assistant, Informant, Funds, Resources. |
| CRediT chip | Role label plus degree marker (Lead, Equal, Supporting). Hover or focus shows the definition (SPEC.md Appendix E) in a tooltip. |
| Match chip | `92% skill match`. |
| Simulation label | Amber dashed border, `triangle-alert` icon, text "Simulation: no real money moves". |
| Record card | Week label and date range, status badge, one-line title, role chip, hours, "Verified by ... on ...". Folded top-right corner marks a record. Selected state: Paper Blue outline. Returned cards show the owner's note in quotes. |
| Verification seal | Round seal with a paper icon (`signature`), "Verified by PaperHouse", "Signed 28 Oct 2026", short hash. Variants: large (verify page), small (cards, print), not valid (red, `circle-x`), revoked (`ban`). |
| Stepper | Numbered steps with done, current and upcoming states and connecting lines (D3, D5, B3). |
| Tabs | Label plus count (Pending 3, Verified 18, Returned 1). |
| Segmented control | Table or Cards (D2), Onsite or Remote. |
| Filters bar | Chips with dropdowns, "Clear all" (C2, F2). |
| Pagination | "Showing 1 to 10 of 24" plus page buttons. |
| Table | Header row, avatar with initials, status badge, row hover, selected row Blue 50. Wide tables scroll horizontally inside their box on mobile. |
| Overlays | Side sheet (desktop) becomes a bottom sheet on mobile. Modal for confirmations (revoke link, remove domain). Toast with Undo ("Entry verified. Undo"). |
| Alerts | Info ("Edits after verification create a new version."), success ("Signature matches."), warning ("Log due Friday, 31 Oct 2026."), error ("We could not load the queue. Check your connection."). |
| Empty state | Icon, title ("All caught up"), one sentence, one action. |
| Skeleton | Grey blocks, pulse disabled under `prefers-reduced-motion`. |
| Avatar | Initials in a circle (RK, NP). |
| Progress bar | "Rp2.700.000 of Rp4.500.000" with percent. |
| Version timeline | "Version 2 · 6 h/week, Approved by both on 1 Sep 2026", "Version 1 · 8 h/week, Change requested 30 Aug 2026". |
| Dot grid background | Used on landing hero and design header (`dotgrid`). |

## 4. Component inventory (build these once)

`apps/web/src/components/ui/` (primitives, Radix based, shadcn/ui style):
`Button`, `IconButton`, `Input`, `Textarea` (with counter), `Select`, `DateInput`, `NumberUnitInput`, `ChipsInput` (skills), `FileDrop`, `Switch`, `Checkbox`, `RadioGroup`, `SegmentedControl`, `Badge`, `Chip`, `Tooltip`, `Tabs`, `Stepper`, `Table`, `Pagination`, `Dialog`, `Sheet` (side on desktop, bottom on mobile), `Toast`, `Alert`, `Skeleton`, `EmptyState`, `ErrorState` (with error code), `Avatar`, `ProgressBar`, `Field` (label, helper, error wrapper), `Card`.

`apps/web/src/components/layout/`:
`Sidebar` (role, active), `TopBar` (role, title, search placeholder, notifications bell with count, "Post a need" for owners), `TabBar` (mobile), `PubBar` (public, optional "Sign in"), `AppShell`.

`apps/web/src/components/domain/`:
`NeedCard`, `NeedTypeChip`, `CreditRoleChip`, `MatchChip`, `SimulationLabel`, `AiDraftedField` (FD), `RecordCard`, `VerificationSeal`, `ApplicationTimeline`, `AgreementDocument` (from `AgreementDoc.dc.html`), `VersionHistory`, `ChangeDiffTable`, `ProjectBody` (shared by A2 and C3, mode public, student, applied), `ProjectNeedsSummary`, `PortfolioPreview`, `QrBlock`, `VerifyChecks`, `NotificationList`, `StatCard`, `TodoList`, `ApplicantRow`, `QueueEntryCard`.

Each component gets a Vitest test for its states and an entry on the internal catalog page `/dev/components` (development only).

## 5. Navigation

Sidebar items (from `Sidebar.dc.html`):

| Role | Items (label, icon, route) |
|---|---|
| Student | Home `house` `/student`; Explore needs `search` `/student/explore`; My applications `send` `/student/applications`; Agreements `handshake` `/student/agreements`; Logbook `notebook-pen` `/student/logbook`; Portfolio `badge-check` `/student/portfolio`; Profile `user` `/profile` |
| Owner | Home `house` `/owner`; My projects `folder-open` `/owner/projects`; Applicants `user-check` `/owner/applicants`; Agreements `handshake` `/owner/agreements`; Verify logs `circle-check` `/owner/verify`; Informant sessions `message-square-text` `/owner/sessions` (FD); Funding `piggy-bank` `/owner/funding` (FD); Profile `user` `/profile` |
| Admin | Overview `layout-dashboard` `/admin`; Campus domains `globe` `/admin/domains`; Users `users` `/admin/users`; Audit log `history` `/admin/audit` |

The sidebar footer shows "Viewing as" with a Student or Owner switch (hidden for admin-only users and for users with one capability) and the person block (initials, name, email or role line).

Mobile tab bar: Home, Explore, Logbook, Portfolio, More (More opens a menu with the remaining sidebar items and Profile). Owners on mobile get: Home, Projects, Verify, Applicants, More.

Top bar search placeholders: student "Search needs, projects, skills"; owner "Search projects, applicants, logs"; admin "Search domains, users, events". Search is P2: until then the field navigates to Explore with `q` for students and is hidden for other roles.

Notification bell shows the unread count; click opens `NotifList` as a dropdown (desktop) or navigates to `/notifications` (mobile).

## 6. Screen map

Columns: design file (desktop, plus `_m` mobile where it exists) -> route (SPEC.md Section 5.1) -> PRD requirement -> main API calls -> states to build -> owner of the slice (PLAN.md). FD rows are built on Final Day only.

### A. Public

| Code | Design files | Route | Req | API | States | Owner |
|---|---|---|---|---|---|---|
| A1 | `A1_Landing`, `A1_Landing_m` (`A1_Landing_v1*` are backups, ignore) | `/` | PRD 1 | `GET /config` | default | Aqsha |
| A2 | `A2_Project`, `A2_Project_m`, uses `ProjectBody mode=public` | `/projects/[slug]` | F2.5 | `GET /public/projects/{slug}` | default, not found | Aqsha |
| A3 | `A3_Portfolio`, `A3_Portfolio_m`, `A3_Portfolio_print` | `/p/[slug]`, `/p/[slug]/print` | F6.5 | `GET /public/portfolios/{slug}` | valid, changed (seal not valid), revoked, not found | Aqsha |
| A4 | `A4_Verify_valid`, `_m` | `/verify/[slug]` | F6.7 | `GET /public/verify/{slug}` | valid | Bendi (logic), Aqsha (UI) |
| A5 | `A5_Verify` (changed), `A5_Verify_revoked`, `_m` | `/verify/[slug]` | F6.7 | same | changed with diff, revoked, invalid signature | Bendi, Aqsha |

### B. Sign in and onboarding

| Code | Design files | Route | Req | API | States | Owner |
|---|---|---|---|---|---|---|
| B1 | `B1_Signin`, `_m` | `/signin` | F1.1, F1.8 | `GET /config`, `GET /auth/google/start`, `POST /auth/demo` | default, demo buttons | Bendi |
| B2 | `B2_Domain`, `_m` | `/signin/not-allowed` | F1.2 | `GET /auth/blocked` | default | Bendi |
| B3 | `B3_Onboarding` (step 1), `B3_Onboarding_2`, `B3_Onboarding_3`, `_m` | `/onboarding?step=` | F1.4 | `GET /reference/skills`, `GET /reference/programs`, `POST /me/onboarding` | steps 1 to 3, validation errors | Aqsha |

### C. Student

| Code | Design files | Route | Req | API | States | Owner |
|---|---|---|---|---|---|---|
| C1 | `C1_Home`, `_m` | `/student` | F3 to F6 | `GET /student/dashboard` | with active agreement, without agreement, returned entry banner | Aqsha |
| C2 | `C2_Explore`, `_m`, `C2_Explore_none`, `G2_Explore_empty`, `G2_Explore_loading`, `G2_Explore_error` | `/student/explore` | F3.1, F3.2 | `GET /needs` | list, no results, empty, loading, error (`EXP-503`) | Aqsha |
| C3 | `C3_Project`, `C3_Project_m` (applied), uses `ProjectBody mode=student|applied` | `/student/projects/[slug]` | F3 | `GET /student/projects/{slug}` | can apply, applied, filled | Aqsha |
| C4 | `C4_Apply`, `_m`, `C4_Apply_done`, `_m` | sheet on C3 (`?apply=`) | F3.3 | `POST /files`, `POST /needs/{id}/applications` | form, validation, success | Aqsha |
| C5 | `C5_Applications`, `_m` | `/student/applications` | F3.4 | `GET /student/applications`, `POST .../withdraw` | tabs All, Active, Closed; status guide | Aqsha |
| C6 | `C6_Agreement`, `_m`, uses `AgreementDoc` | `/student/agreements/[id]` | F4.3, F4.5 | `GET /agreements/{id}`, approve, request-change | awaiting your approval, approved, change requested | Aqsha |
| C7 | `C7_Logbook`, `_m`, `G2_Logbook_empty`, `_loading`, `_error` | `/student/logbook` | F5 | `GET /student/agreements/{id}/entries`, `POST` entries, `PATCH`, submit | list, selected returned entry, new entry form, empty, loading, error | Aqsha (UI), Kevin (API) |
| C8 | `C8_Portfolio`, `_m`, `C8_Portfolio_revoke`, `_m` | `/student/portfolio` | F6.2 | `GET /student/portfolio`, `PUT public-entries`, `POST sign`, `POST revoke`, QR | never signed, up to date, needs re-sign, revoke dialog, revoked | Aqsha (UI), Bendi (API) |
| C9 | `C9_Profile`, `_m` | `/profile` | F1.7 | `GET /me`, `PATCH /me/profile`, `PATCH /me/privacy`, `POST /auth/logout-all`, `POST /me/deletion-request` | tabs Profile, Skills, Privacy, Account | Aqsha |

### D. Project owner

| Code | Design files | Route | Req | API | States | Owner |
|---|---|---|---|---|---|---|
| D1 | `D1_Home` | `/owner` | F2.6 | `GET /owner/dashboard` | default, no projects | Aqsha |
| D2 | `D2_Projects` | `/owner/projects` | F2.6 | `GET /owner/projects` | table, cards, status filters | Aqsha |
| D3 | `D3_Post` | `/owner/projects/new`, `/owner/projects/[id]/edit` | F2.2 to F2.4 | `POST/PATCH /owner/projects`, `POST /owner/projects/{id}/needs`, `PATCH /owner/needs/{id}`, `POST publish` | steps 1 to 3, per need type fields, live preview, ready to publish | Aqsha (UI), Kevin (API) |
| D4 | `D4_Applicants` | `/owner/applicants` | F3.6, F3.7 | `GET /owner/needs/{id}/applications`, `GET /owner/applications/{id}`, decision, bulk-decision | list with selection, detail panel, accept | Aqsha |
| D5 | `D5_Builder`, uses `AgreementDoc status=draft` | `/owner/agreements/[id]` | F4.1, F4.2 | `GET /agreements/{id}`, `PUT draft`, `POST send` | draft v1, draft vN after change request, sent | Aqsha (UI), Kevin (API) |
| D6 | `D6_Verify`, `D6_Verify_empty`, `G2_Queue_empty`, `_loading`, `_error` | `/owner/verify` | F5.4 | `GET /owner/verify-queue`, verify, return, bulk-verify | queue, return with note, toast with Undo, all caught up, loading, error | Aqsha (UI), Kevin (API) |

Undo on the verify toast: the toast appears for 6 seconds; the verify request is sent only when the toast closes without Undo.

### E. Final Day features (FD, build on 16 Dec 2026)

| Code | Design files | Route | Req | API | Owner |
|---|---|---|---|---|---|
| E1 | `E1_Paste`, `E1_Paste_error` | `/owner/projects/[id]/paste` | F7 | `POST /owner/projects/{id}/paste-drafts`, then `POST needs` | Bendi, Kevin |
| E2 owner | `E2_Sessions` | `/owner/sessions` | F8.1, F8.5 | sessions, consents, consents.csv | Kevin (API), Aqsha (UI) |
| E2 public | `E2_Consent`, `E2_Consent_m`, `E2_Consent_ok_m`, `E2_Consent_wd_m` | `/consent/[sessionSlug]`, `/consent/receipt/[token]` | F8.2 to F8.4 | public sessions, consents, withdraw | Kevin, Jessica (API), Aqsha (UI) |
| E3 owner | `E3_Funding` | `/owner/funding` | F9.1, F9.3 | funding-goals, pledges | Jessica (logic), Aqsha (UI) |
| E3 public | `E3_Pledge`, `E3_Pledge_m` | `/projects/[slug]/pledge/[goalId]` | F9.2, F9.4 | `POST /public/funding-goals/{id}/pledges` | Jessica, Aqsha |

### F. Admin and G. System

| Code | Design files | Route | Req | API | Owner |
|---|---|---|---|---|---|
| F1 | `F1_Domains`, `F1_Domains_remove` | `/admin/domains` | F11.1, F11.2 | domains, blocked-signins | Bendi |
| F2 | `F2_Audit` | `/admin/audit` | F11.3 | audit, audit.csv | Kevin |
| Users | (not designed; use D2 table style) | `/admin/users` | F11.4 | admin users | Bendi |
| G1 | `G1_Notifications`, `G1_Notifications_m`, `NotifList` | dropdown, `/notifications` | F10 | notifications, read | Aqsha |
| G2 | `G2_*` files | inside C2, C7, D6 | F12.1 | n/a | Aqsha |
| G3 | `G3_Error` (404), `G3_Error_perm` (403) | not-found, `/403` | F12.2 | n/a | Aqsha |

## 7. Clickable prototype path (for the semifinal video)

The design's prototype note: press Play on D3. Path: **D3 -> C2 -> C3 -> C4 -> D4 -> D5 -> C6 -> C7 -> D6 -> C8 -> A3 -> A4 -> A5**. The coded app must support the same path with demo sign-in, switching between the owner and student personas. Use it as the backbone of the video storyboard (PLAN.md Section 6).

## 8. Deliberate differences from the design

| Where | Design | Build | Why |
|---|---|---|---|
| B1 | "Prototype: try a non-campus account" link | Demo persona buttons under a "Prototype" divider when `demoLogin` is on | Judges need access without campus Google accounts (F1.8) |
| A4, A5 technical details | One "Signer key" line | Two lines: "Ed25519 key" and "ML-DSA-65 key" with fingerprints | Hybrid signature (SPEC.md Section 9) |
| A4 checks | "Signed with the PaperHouse server key." | "Signed with both PaperHouse keys (Ed25519 and ML-DSA-65)." | Same |
| A5 advice (changed) | "...then a new link and QR code are issued." | "...then the student re-signs. The link and QR code stay the same." | Re-signing keeps the slug (F6.3); only revoke plus new link changes it |
| Portfolio slug | 4 random characters (`nadia-putri-7f3k`) | 6 random characters | Harder to guess |
| `/verify` landing, `/student/agreements`, `/owner/agreements`, `/admin/users` | not drawn | Build from existing components and table styles | Needed for navigation |
| Top bar search | Active search field | P2; navigates to Explore with `q` for students | Scope |
| Verified and pending badge text | #1E8E3E and #B06000 | #137333 and #995200 | Text on the light badge backgrounds failed WCAG AA contrast (3.7:1 and 4.3:1) in the axe checks |
| C9 email notifications | Toggle | Toggle is stored; emails are not sent | Non-goal (PRD 2.2) |
| C9 tabs | Tab strip Profile, Skills, Privacy, Account | Anchor links to the sections on one page (hidden on mobile); skills and privacy save on change, profile saves with "Save profile" | One page keeps every setting reachable at 390 px |
| F1 blocked attempts | "Last attempt" with a time | Day only | Attempts are counted per domain per day without names (F1.3), so no time exists |
| F1 "Added by" | Admin name | Admin name, or "Setup" for domains created by migrations or seed | Seeded domains have no admin |
| G3 403 | Project-specific copy and "Switch to owner view" | Generic copy and "Open your profile" | The route guard does not know which project or role the page needed |
| Wide tables (D2, D4, F1, F2, Users) | Fixed width | Scroll horizontally inside a focusable region at 390 px | Columns stay readable; axe `scrollable-region-focusable` |
| A1 hero note | "Only @demo.ac.id and @student.demo.ac.id accounts can sign in." | "Sign in with an allowed campus Google account, or use a demo account on the sign-in page." | The allowlist differs per deployment and is managed in F1 |
| A1 QR pictures | A QR image of the demo link | A QR icon | The landing page is static; a real QR lives on the portfolio and verify pages |
| A1 heading size | 52 px | `text-display` (40 px) | Only token sizes |
| Public bar "Projects" | Links to A2 | Links to the seeded demo project page | There is no public project list yet |
| Language | English copy | Indonesian by default with an EN/ID switch in the top bars; the choice is a `ph_locale` cookie read on the server | The team's request (27 Nov 2026); English stays available for judges |
| Theme | Light only | Light and dark, switch in the top bars, follows the system until chosen; dark values override the same tokens in `globals.css` | The team's request (27 Nov 2026) |
| Page changes | Not specified | A 3 px progress bar at the top while a page loads | The team's request (27 Nov 2026) |
| Public pages | Static | Sections fade in on scroll (GSAP ScrollTrigger), off with reduced motion | The team's request (27 Nov 2026) |
| C9 photo | Initials avatar | Optional profile photo (PNG, JPG or WebP up to 2 MB), initials when none | The team's request (27 Nov 2026) |
| C2 search placeholder | "Search by project, role or skill" | "Search by project, role, skill or researcher" | Search also matches the project owner's name (SPEC 8.2); the team's request (28 Nov 2026) |
| Form labels | No required marker | A red asterisk after the label of every required field, with `aria-required` on the control | Required and optional fields looked the same; the team's request (28 Nov 2026) |
| Skills inputs | No hint | "Separate skills with a comma or press Enter." under every skills field | The team's request (28 Nov 2026) |
| Need form "Apply by" | Free date | Any date can be picked; the hint "Within the project period: {period}" shows the allowed range and the API rejects dates outside it | Apply-by must fall within the project dates (SPEC 8.2); the team's request (28 Nov 2026) |
| Owner project page (`/owner/projects/{id}`, not drawn) | Not drawn | A "To do" card above the stats with four actions: Review application, Complete agreement, Revise agreement and Review log, each linking to its screen | Owners did not know the next step after accepting an applicant; the team's request (28 Nov 2026) |
| C7 logbook | One agreement | An "Agreement" picker when the student has more than one agreement, with a warning badge "{count} to do" and "({count} to do)" per option; a "To do" card listing weeks with no log yet, drafts and returned entries, each with "Log week {week}" or "Open week {week}" | Students with several projects could only reach one logbook; the team's request (28 Nov 2026) |
| D6 status tabs | Pending, Verified and Returned shown as counts | They are links (`?status=verified`, `?status=returned`) that list those entries read-only, newest first, with the verifier and date or the return note; a "Project" filter (`?project=`) appears when the owner has more than one published project | The team's request (28 Nov 2026); `GET /owner/verify-queue?status=` |
| D4 decisions | Accept and Decline act at once | A confirmation dialog before accept and decline (single and bulk); declining asks for a required reason the student sees under "Reason from {owner}" | The team's request (28 Nov 2026); SPEC 8.4 |
| D4 need picker | Plain need list | A warning badge "{count} to review" next to the label, and "({count} to review)" after each need that has applicants waiting for a decision | The team's request (28 Nov 2026) |
| D3 review and publish step | Publish panel only | A sticky bar with the project title and "Publish project" once the publish panel scrolls away | The team's request (28 Nov 2026) |

## 9. Quality bar for every screen

- Compare the coded screen with its `.dc.html` at 1440 px and 390 px. Spacing, type and colour must match the tokens; small differences from the canvas renderer are fine.
- Keyboard: every action reachable with Tab, visible focus ring, Escape closes sheets and dialogs, D6 shortcuts V, R, J, K.
- Screen readers: landmarks (`header`, `nav`, `main`), headings in order, `aria-live="polite"` for toasts, status badges readable as text.
- Reduced motion respected.
- No layout shift when data loads (skeleton sizes match content).
- Every state listed in Section 6 exists and is reachable in mock mode (`NEXT_PUBLIC_API_MOCK=1`) through a query parameter `?state=empty|loading|error` on development builds.
