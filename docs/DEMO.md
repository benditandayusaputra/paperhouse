# PaperHouse: 5-minute demo script

For the Final Day pitch and for judges who try the product alone. All data is synthetic.

## Before the demo

- Reset the data the morning of the demo: `make seed ANCHOR=2026-12-16` (locally) or the same command against the judged deployment. The seed is deterministic: Nadia has weeks 1 to 6 verified and signed, week 7 returned, week 8 pending, and the portfolio link `nadia-putri-7f3k9q`.
- Open two browser windows side by side: **left** signed in as "Demo account: owner" (Dr. Rina Kartika), **right** as "Demo account: student" (Nadia Putri). Use a private window for one of them, since both share cookies otherwise.
- Have a phone ready with the camera app, for the QR code.
- Fallback if the server or network is down: on a team laptop run `docker compose up -d && make seed ANCHOR=2026-12-16` and use http://localhost:3000 (SPEC 18.4, rehearsed in T3.7).

## Script

| Time | Who and where | Do | Say |
|---|---|---|---|
| 0:00 | Presenter | Landing page | "Students do real research work for lecturers, but nothing proves it. Agreements are verbal, logs are never kept, and a CV line like 'research assistant' cannot be checked. PaperHouse gives every project one page for its needs and turns each accepted role into a verified record." |
| 0:30 | Owner (left) | Home, then My projects, then open "Mapping student commuting patterns in Greater Jakarta" | "Dr. Rina posts what her project needs: assistants, informants, funds or equipment. Each need lists CRediT roles, hours and skills." |
| 1:00 | Student (right) | Explore needs | "Nadia sees open needs ranked by how well her skills match. She applied, was accepted, and the agreement was created automatically." |
| 1:20 | Student | Agreements, open PH-AGR-0012 | "The agreement has versions. Nadia asked for fewer hours around midterms; Rina sent version 2; Nadia approved it. Version 2 was signed the moment both agreed." |
| 1:50 | Student | Logbook, open week 7 (Returned) | "Each week Nadia logs what she did. Rina returned week 7 with a note: attach the cleaned CSV." Attach a file, then **Resubmit**. |
| 2:20 | Owner (left) | Verify logs | "Only the project owner can verify, never the student. The queue works from the keyboard." Press **V** on week 7 and week 8. Point at the Undo toast. |
| 2:50 | Student | Portfolio | "Verified weeks can go public. Nadia chose weeks 1 to 6 and signed them. The signature is hybrid: Ed25519 and the post-quantum ML-DSA-65, and both must hold." |
| 3:15 | Phone | Scan the QR code on the portfolio | The verify page shows **Valid** with three passed checks and both key fingerprints. "Anyone, for example a scholarship committee, can check this without an account." |
| 3:45 | Student | Logbook, edit verified week 6 from 6 h to 9 h | "What if someone inflates the hours? Editing a verified entry never changes it; it creates version 2 in pending." |
| 4:05 | Phone | Reload the verify page | It shows **Changed** with the difference "Hours 6 h to 9 h". "The record no longer matches what was signed, and the verifier sees exactly what changed." |
| 4:25 | Admin (left, switch account to "Demo account: admin") | Audit log, filter Verified, Export CSV | "Every verification, signature and revocation is in an append-only audit log with the content hash." |
| 4:45 | Presenter | Back to the landing page | "Today we build three more parts: paste-to-post with the Gemini API, informant consent, and simulated funding goals. They are behind flags, so the core journey you just saw is never at risk." |

## Questions judges are likely to ask

| Question | Short answer | Who |
|---|---|---|
| Why not just a PDF certificate? | A PDF can be edited. The verify page re-checks the signature against the current data and shows exactly what changed. | Bendi |
| Why two signature algorithms? | Ed25519 is fast and proven; ML-DSA-65 (FIPS 204) resists future quantum attacks. A record is valid only if both verify, so breaking one is not enough. | Bendi |
| Can a student verify their own work? | No. The API checks that the verifier owns the project and is not the student; a test proves it (`TestVerify_F5_7_CannotVerifyOwnEntry`). | Kevin |
| What happens to old records if a campus domain is removed? | New sign-ins from that domain stop. Verified records and signed links stay valid; a test proves it. | Bendi |
| Is the funding real? | No. F9 is a simulation; every funding view says so, and no money or bank details are handled. | Jessica |
| Did you use AI? | Yes, and it is disclosed module by module in the README. Every member can explain the parts they own. | All |

## After the demo

Run `make seed ANCHOR=2026-12-16` again: the demo edits week 6 and verifies weeks 7 and 8.
