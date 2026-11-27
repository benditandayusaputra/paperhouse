# PaperHouse: Final Day plan (16 Dec 2026)

> Update 27 Nov 2026: the organisers allow finishing the whole application before Final Day, so F7, F8 and F9 were built early, each behind its flag. Migrations are numbered `000003_funding`, `000004_informant_consent` and `000005_paste_drafts` (`000002_user_avatars` came first). The cards below stay as the record of how each feature was planned.

Task cards for the three features we build in the session (PLAN Section 9), the checks to finish before the session, and the record the handbook asks for. Specs: PRD F7 to F9, SPEC Section 14, `api/openapi.yaml` (tag `final-day`), `docs/schema.sql` part 2, designs E1 to E3.

## Record

| Item | Value |
|---|---|
| Tag `final-day-start` (pushed by Bendi, 15 Dec 23:00 WIB) | *hash* |
| Production tag before the session | `v1.0.0` |
| Final tag | `v1.1.0` |
| Session start and cutoff | *from the check-in* |
| Restore drill (T3.6) | *date, file restored, row counts from `restore-drill.sh`* |
| Local fallback rehearsal (T3.7) | *date, laptops, result* |

## Before the session (by 15 Dec 18:00 WIB, code freeze)

- [x] Feature flags default to off: `FEATURE_PASTE_TO_POST`, `FEATURE_CONSENT`, `FEATURE_FUNDING` default to `false` in `apps/api/internal/config/config.go` and in `apps/api/.env.example`; `GET /api/v1/config` exposes them to the web.
- [x] No Final Day code in the repository (checked 27 Nov 2026): `apps/api/migrations` holds only `000001_init`, and `git grep -nE "paste_drafts|informant_sessions|funding_goals|pledges" -- apps/` finds only a comment in `000001_init.up.sql`, the "Simulated pledges" hint on the funds need card, and the generated API types (the contract is written in advance). Re-run before tagging.
- [x] Gemini key works (27 Nov 2026, from a laptop): the live fixture test `go test -tags=gemini ./internal/platform/gemini` drafted 4 of 5 sample messages correctly with `gemini-3.1-flash-lite` (message 4 missed the `investigation` role). `gemini-flash-latest` and `gemini-3.8-flash` answered 503 or timed out that day, and `gemini-2.5-flash` is closed to new keys. Repeat from the server before the demo:
  ```bash
  cd ~/paperhouse && set -a && . ./.env.production.api && set +a && curl -fsS "https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent" -H "x-goog-api-key: ${GEMINI_API_KEY}" -H "Content-Type: application/json" -d '{"contents":[{"parts":[{"text":"Reply with the word OK."}]}]}' | head -c 400
  ```
  Expect a JSON body that contains `OK`. Write the date here.
- [x] Sample messages for F7 saved as `apps/api/testdata/paste/01_assistant_full.txt` to `05_*.txt` with the expected JSON next to each (SPEC Appendix C).
- [ ] `go doc google.golang.org/genai` read by Bendi; the dependency is listed in SPEC Section 4, so adding it on the day needs no extra approval.
- [ ] Every member has run `make dev`, `make seed` and the full e2e suite on their own laptop.
- [ ] Production on `v1.0.0`, staging on the same commit, `make seed ANCHOR=2026-12-16` run on the judged deployment.

## Rules for the day

- Each card is independent and sits behind its own flag. An unfinished feature stays off and never blocks the core demo (docs/DEMO.md).
- Contract first: the paths and schemas already exist in `api/openapi.yaml`. If a shape must change, change the contract, run `make gen-api`, then the code.
- One migration per feature, up and down, in the numbers below. Never edit `000001`.
- Every member commits their own work from their own account; gitmoji plus an imperative sentence.
- Each feature gets at least the tests named on its card before its flag goes on.
- Check in at the cut line time on each card. If the card is behind, drop the item named in "Cut line", not the tests.

## Shared pieces (first 20 minutes, Bendi)

- `middleware.RequireFeature(enabled bool)` returning `domain.ErrFeatureDisabled` (403 `feature_disabled`) when the flag is off; one route group per feature.
- Per-route rate limiters reuse `rateLimit` in `router.go`; F8 and F9 limit per IP, F7 per user (like `uploadLimit`).
- Web: a `useFeature(name)` helper reading `GET /config` (`useConfig` already exists) to hide entry points when a flag is off.
- Test: `TestFeatures_FlagsOffReturnFeatureDisabled` covering one endpoint per feature.

## FD1. F7 Paste-to-post (Bendi; Kevin API, Aqsha E1)

Done when: four of the five sample messages produce a correct editable draft (PRD F7).

Steps:
1. Migration `000002_paste_drafts` (table from `docs/schema.sql`).
2. `domain/paste.go`: `RedactMessage` (emails, Indonesian phone numbers `(\+62|62|0)8[0-9\- ]{7,13}`, URLs, lines starting with Hubungi, Contact, CP, WA, case-insensitive) and `NormalizeDraft` (dates to `YYYY-MM-DD` in the current WIB year, hours 1 to 40, roles from the CRediT enum; invalid fields become empty with "Could not read this field").
3. `platform/gemini/client.go` and `prompt.go`: `google.golang.org/genai`, model `GEMINI_MODEL`, temperature 0.2, JSON response schema equal to `PasteDraft`, 20 s timeout, one retry on 5xx. The system instruction is the text in SPEC 14.1.
4. `usecase/paste/service.go` behind a `Drafter` port so tests use a fake; `repository/postgres/paste_drafts.go`; `handler/paste.go`; route `POST /owner/projects/{projectId}/paste-drafts` (owner of the project only, 10 per hour per owner).
5. Web E1 at `/owner/projects/[id]/paste`: textarea with counter (2,000), "Draft with AI", fields with the `ai` badge, a confirm control per field, publish disabled until required fields are confirmed, then the existing `POST /owner/projects/{id}/needs` with `source: "paste"`. Error state from `E1_Paste_error`.

Tests:
- `TestRedact_F7_2_RemovesContactsBeforeSending` (unit, all patterns).
- `TestNormalizeDraft_F7_3_InvalidFieldsBecomeEmptyWithReason` (unit).
- `TestPaste_F7_OnlyRedactedTextReachesTheModel` (integration with a fake drafter that records its input).
- `TestPaste_F7_OtherOwnersProjectIsNotFound` and the flag-off test.
- Fixture run against the real model, by hand before the demo: count how many of the five drafts match; write the score here.
- e2e: `F7 owner confirms AI-drafted fields and publishes` with MSW or a fake drafter selected when `APP_ENV=local`.

Cut line (decide at check-in): no Gemini retry. Fallback if the model misbehaves: keep the flag off and show E1 in the deck.

## FD2. F8 Informant sessions and consent (Kevin; Jessica API, Aqsha E2)

Done when: an informant sees session details only after consenting, and consent is stored with a timestamp (PRD F8).

Steps:
1. Migration `000003_informant_consent` (`informant_sessions`, `consents`).
2. `domain/consent.go`: next code `INF-NN` per project, `deleteBy = withdrawnAt + 7 days`, slot counting.
3. Receipt token: 32 bytes from `crypto/rand`, base64url, only its SHA-256 stored; returned once.
4. Endpoints from the contract: owner sessions (create, edit, open, close), owner consents list and CSV (code, agreed time, status, withdrawn and deletion dates, no names), public session, consent, receipt, withdraw. Public consent limited to 5 per 10 minutes per IP.
5. Audit `consent_given` and `consent_withdrawn`; owner notification for a new consent.
6. Web: `/owner/sessions` (E2_Sessions), public `/consent/[sessionSlug]` and `/consent/receipt/[token]` (E2_Consent, `_ok_m`, `_wd_m`); public pages render on the server like `/verify`.

Tests:
- `TestConsent_F8_3_DetailsOnlyAfterConsent` (the public session response has no time, place or contact; the consent response has them).
- `TestConsent_F8_3_StoredWithTimestampVersionAndCode`.
- `TestConsent_F8_4_WithdrawFreesTheSlotAndSetsDeleteBy`.
- `TestConsent_SlotsFullReturnsNoSlotsLeft`, `TestConsent_ReceiptTokenIsStoredHashed`, `TestConsent_F8_5_CSVHasNoNames`.
- e2e: `F8 informant consents, sees the details, then withdraws`.

Cut line: no CSV export. Fallback: flag off; the informant need still shows on the project page as today.

## FD3. F9 Funding goals (Jessica logic; Aqsha E3, Bendi review)

Done when: pledges update the progress bar and every view is labelled as a simulation (PRD F9).

Steps:
1. Migration `000004_funding` (`funding_goals`, `pledges` with the `simulated = true` check).
2. `domain/funding.go`: `Progress{Pledged, Target, Percent, BarPercent, Remaining, Supporters}` with `percent = floor(100 * pledged / target)`, bar capped at 100, `remaining = max(0, target - pledged)`.
3. Endpoints: owner goals (create, edit, close), owner pledges list, public pledge. Pledge needs `acknowledgeSimulation: true` (else 422 `simulation_not_acknowledged`), amount Rp10.000 to Rp100.000.000, 5 per 10 minutes per IP. Every funding response carries `"simulation": true`.
4. Audit `pledge_simulated`; owner notification for a new pledge.
5. Web: `/owner/funding` (E3_Funding) and the pledge sheet at `/projects/[slug]/pledge/[goalId]` (E3_Pledge) with presets Rp100.000, Rp250.000, Rp500.000 or other. The `simulation` chip ("Simulation: no real money moves") on every view, including the public project page.

Tests:
- `TestProgress_F9_3_PercentFloorBarCapAndRemaining` (unit, table: 0, partial, exactly target, over target).
- `TestPledge_F9_2_RequiresSimulationAcknowledgement`.
- `TestPledge_F9_2_AmountLimits` and `TestPledge_DatabaseRejectsNonSimulated` (insert with `simulated = false` fails).
- `TestFunding_F9_4_EveryResponseSaysSimulation`.
- e2e: `F9 supporter pledges and the bar moves, labelled as a simulation` with an axe check.

Cut line: no owner supporters table. Fallback: flag off.

## FD4. Release (Bendi; Jessica)

1. Merge the finished features; run the full CI and e2e on `main`.
2. In `~/paperhouse/.env.production.api` set the flags of the finished features to `true`; leave unfinished ones `false`.
3. A member pushes tag `v1.1.0`; `deploy-production` deploys it. Check `/api/v1/readyz` and the core journey from docs/DEMO.md.
4. README: fill "Versions and Final Day" (this file's record, final tag, what changed per feature), member contributions, and the AI assistance rows for the new modules.
5. Submit the package and the deck before the cutoff.
