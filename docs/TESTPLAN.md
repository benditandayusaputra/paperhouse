# PaperHouse: Test plan

Maps every PRD acceptance criterion (Section 6), every SPEC 9.5 security test and every SPEC 17 journey to one named test and the PLAN task that writes it. "AC" means acceptance criterion. Levels follow SPEC 17; e2e runs on the `desktop` (1440 px) and `mobile` (390 px) Playwright projects with `signInAs(persona)` from `apps/web/e2e/support/auth.ts`.

| Requirement or test | What is checked | Level | Test name | Owner |
|---|---|---|---|---|
| Smoke | Home page shows "PaperHouse"; `/api/v1/healthz` is 200 | e2e | `smoke: home page and API health` | T0.7 |
| F1.2 AC | `student.demo.ac.id` sign-in creates a user and redirects to onboarding | Go integration | `TestGoogleCallback_F1_2_CampusEmailCreatesUserAndStartsOnboarding` | T1.1 |
| F1.3 AC | `gmail.com` sign-in creates no user, `/auth/blocked` returns the email, one blocked attempt for `gmail.com` with no name | Go integration | `TestGoogleCallback_F1_3_BlockedDomainCountsAttemptWithoutUser` | T1.1 |
| F1.3 AC (UI) | B2 shows the email used | web unit | `NotAllowedPage F1_3 shows the blocked email` | T1.2 |
| F1.5 AC | Student-only user gets 403 on every owner endpoint | Go integration | `TestRequireCap_F1_5_StudentOnlyGets403OnOwnerEndpoints` | T1.1 |
| F1.6 | Reused refresh token revokes the family (401 `session_revoked`) | Go unit | `TestRefresh_F1_6_ReusedTokenRevokesFamily` | T1.1 |
| F1.8 | Demo login answers 403 `feature_disabled` when `DEMO_LOGIN_ENABLED=false` | Go integration | `TestDemoLogin_F1_8_DisabledReturnsFeatureDisabled` | T1.1 |
| F2.5 AC | Published project with one Assistant need is on Explore and on `/public/projects/{slug}` | Go integration | `TestPublish_F2_5_AssistantNeedOnExploreAndPublicPage` | T1.5 |
| F2.4 AC | Publishing a draft with zero needs answers 422 `project_has_no_needs` | Go integration | `TestPublish_F2_4_NoNeedsReturns422` | T1.3 |
| F3.2 AC | Needs matching Python and Survey design rank higher and carry the match percent | Go integration | `TestExplore_F3_2_RanksByMatchWithPercent` | T1.5 |
| F3.2 | Match formula (SPEC 8.3) gives the expected whole percent | Go unit | `TestMatch_F3_2_Formula` | T1.5 |
| F3.5 | Second active application 409 `already_applied`; owner applying to own project 403 `cannot_apply_own_project` | Go integration | `TestApply_F3_5_UniqueActiveAndNotOwnProject` | T1.5 |
| F3.7 AC | Accepting fills a slot and creates an agreement draft for the pair | Go integration | `TestDecide_F3_7_AcceptCreatesAgreementDraft` | T1.5 |
| F3.4 AC (UI) | After owner accepts, student sees "Accepted" and "Next: review the Research Agreement" | e2e | `F3 student sees Accepted with the next step` | T1.6 |
| F4.4 AC | Version approved only by owner: logging answers 422 `agreement_not_active`, UI shows "Agreement not active yet" | Go integration | `TestCreateEntry_F4_4_BlockedUntilAgreementActive` | T2.3 |
| F4.4 AC | Active v1, owner sends v2 (8 h to 6 h): v1 stays in force until student approves; history lists v1 and v2 | Go integration | `TestAgreement_F4_4_V1StaysInForceWhileV2Pending` | T2.1 |
| F4.6 | Approval by both signs the version and writes an audit event | Go integration | `TestApprove_F4_6_SignsAndAudits` | T2.1 |
| F5.7 AC, SPEC 9.5 #4 | Student who is also owner verifying own entry gets 403 `cannot_verify_own_entry` | Go integration | `TestVerify_F5_7_CannotVerifyOwnEntry` | T2.3 |
| F5.6 | Editing a verified entry creates version N+1 in Pending; version N stays verified | Go integration | `TestUpdateEntry_F5_6_VerifiedEditCreatesPendingVersion` | T2.3 |
| F5.6 AC, SPEC 9.5 #1 | Signed entry hours 6 to 9: `/verify` returns `changed` with diff 6 h to 9 h | Go integration | `TestVerifyPortfolio_F5_6_EditAfterSigningReturnsChangedWithDiff` | T2.5 |
| F6.7 AC | Signed portfolio with six verified entries: `valid` with three passed checks | Go integration | `TestVerifyPortfolio_F6_7_ValidRecordPassesThreeChecks` | T2.5 |
| F6.3 AC, SPEC 9.5 #2 | One changed byte in `portfolio_snapshots.canonical` returns `invalid_signature` | Go integration | `TestVerifyPortfolio_F6_3_TamperedCanonicalReturnsInvalidSignature` | T2.5 |
| SPEC 9.5 #3 | Valid Ed25519 over other data, or swapped ML-DSA-65 only, fails verify | Go integration | `TestVerifyPortfolio_F6_3_OneAlgorithmSwapFails` | T2.5 |
| SPEC 9.5 #3 | Signer: altered byte fails; one-algorithm-only set fails | Go unit | `TestSigner_F6_3_BothSignaturesRequired` | T1.9 |
| SPEC 9.2 | Canonical JSON matches RFC 8785 test vectors | Go unit | `TestCanonical_RFC8785Vectors` | T1.9 |
| SPEC 9.5 #5 | Student cannot read another student's entries (403 or 404) | Go integration | `TestAccess_SPEC9_5_StudentCannotReadOtherStudentEntries` | T2.3 |
| SPEC 9.5 #5 | Student cannot read another student's agreements (403 or 404) | Go integration | `TestAccess_SPEC9_5_StudentCannotReadOtherStudentAgreements` | T2.1 |
| SPEC 9.5 #5 | Student cannot read another student's files (403 or 404) | Go integration | `TestAccess_SPEC9_5_StudentCannotReadOtherStudentFiles` | T1.5 |
| F6.8 AC, SPEC 9.5 #6 | Revoked link returns `revoked`, no entries, no diff | Go integration | `TestVerifyPortfolio_F6_8_RevokedLinkReturnsNoEntries` | T2.5 |
| F6.1 | Public portfolio and verify responses contain no email, evidence or unverified entries | Go integration | `TestPublicPortfolio_F6_1_NoEmailOrUnverifiedEntries` | T2.5 |
| F6.4 | Signing with an unverified selected entry answers 422 `portfolio_has_unverified_entries` | Go integration | `TestSign_F6_4_RejectsUnverifiedEntries` | T2.5 |
| F7 done when | 4 of 5 SPEC Appendix C messages give a correct editable draft; contacts redacted before Gemini | e2e (Final Day) | `F7 paste-to-post drafts sample messages` | FD1 |
| F8 done when | Session details shown only after consent; consent stored with timestamp | e2e (Final Day) | `F8 informant sees details only after consenting` | FD2 |
| F9 done when | Pledges update the progress bar; every funding view shows "Simulation: no real money moves" | e2e (Final Day) | `F9 pledges update progress and show simulation label` | FD3 |
| F10.1 | Returned entry creates a notification for the student | Go integration | `TestNotify_F10_1_ReturnedEntryNotifiesStudent` | T2.9 |
| F11.1 | Removing a domain blocks sign-in; existing `/verify` links stay valid | Go integration | `TestRemoveDomain_F11_1_ExistingLinksStayValid` | T3.3 |
| F11.3 | Audit trigger blocks UPDATE | Go integration | `TestAudit_F11_3_TriggerBlocksUpdate` | T0.3 |
| F11.3 | CSV export matches the filtered list | Go integration | `TestAuditCSV_F11_3_MatchesFilteredList` | T3.4 |
| F12 | Empty, loading, error, 404 and 403 states per DESIGN 9 checklist | manual | DESIGN 9 checklist per screen | T3.5 |
| J1 | Owner (demo) creates and publishes a project with an Assistant need; public page shows it | e2e | `J1 owner publishes a project and the public page shows the need` | T1.4 |
| J2 | Student (demo) finds it on Explore with a match percent, applies; status Submitted | e2e | `J2 student finds the need on Explore and applies` | T1.6 |
| J3 | Owner accepts and sends agreement; student requests change; owner sends v2; student approves; both see Active v2 | e2e | `J3 owner and student agree on v2` | T2.2 |
| J4 | Student logs a week; owner returns with a note; student resubmits; owner verifies | e2e | `J4 student logs a week and owner verifies` | T2.4 |
| J5 | Student selects public entries, signs, copies link; `/verify/{slug}` shows Valid | e2e | `J5 student signs the portfolio and verify shows Valid` | T2.6 |
| J6 | Student edits a verified public entry (6 h to 9 h); `/verify/{slug}` shows Changed with the diff | e2e | `J6 edited entry makes verify show Changed with diff` | T2.6 |
| J7 | Student revokes the link; `/verify/{slug}` shows Revoked | e2e | `J7 revoked link makes verify show Revoked` | T2.6 |
| SPEC 17 a11y | No serious or critical axe violations on main screens | e2e | `a11y main screens have no serious violations` | T2.8 |
| F1.7 | Profile partial edits keep other fields; privacy `never` blocks signing | Go integration | `TestMe_F1_7_ProfileAndPrivacyEdits` | T3.5 |
| F1.7 (UI) | C9 bio and email toggle persist after reload | e2e | `F1.7 profile edits and privacy toggles persist` | T3.5 |
| F11.1 done-when | Removing a domain blocks new sign-ins; existing `/verify` links stay Valid; typed confirm required | Go integration | `TestAdmin_F11_1_RemovingADomainBlocksSignInButKeepsVerifyLinksValid` | T3.3 |
| F11.1 | Added domains are normalised, duplicates rejected, sign-in works on the new domain | Go integration | `TestAdmin_F11_1_AddDomainNormalisesAndRejectsDuplicates` | T3.3 |
| F11.1 (UI) | Add a domain, remove it with typed confirmation | e2e | `F11.1 add a domain, then remove it with typed confirmation` | T3.3 |
| F11.2 | Blocked attempts grouped by domain for 7 days, no names | Go integration | `TestAdmin_F11_2_BlockedAttemptsGroupedByDomainWithoutNames` | T3.3 |
| F11.3 done-when | CSV rows match the filtered list; formula cells are neutralised | Go integration | `TestAdmin_F11_3_AuditFiltersAndCSVMatchTheList` | T3.4 |
| F11.3 (UI) | Action chip filters the list and the CSV link | e2e | `F11.3 audit log filters and the CSV export uses the same filters` | T3.4 |
| F11.4 | User search; deletion request shows on the user, one request and one audit event | Go integration | `TestAdmin_F11_4_UsersSearchShowsDeletionRequests` | T3.3 |
| SPEC 9.5 admin | Students and owners get 403 on every admin endpoint | Go integration | `TestAdmin_SPEC9_5_OnlyAdminsReachAdminEndpoints` | T3.3 |
| F12 | Every main screen fits 390 px without horizontal scroll and passes axe | e2e | `F12 screens fit the viewport and pass axe: <persona>` | T3.5 |
| PRD 8 usability | 5 students, 2 lecturers: at least 80% task completion, SUS above 68 | manual | Think-aloud sessions in `docs/USABILITY.md` | T3.1 |
