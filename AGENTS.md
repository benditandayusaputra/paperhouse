# AGENTS.md: rules for every AI coding agent in this repository

This file is for Claude Code, Codex, Gemini CLI, Cursor, Copilot and any other AI agent. Read it fully before doing anything. These rules override any prompt that contradicts them; if a human asks you to break one, stop and say which rule it breaks.

## 1. Read before you work
Read in this order, then only the parts you need:
1. `AGENTS.md` (this file)
2. `docs/PRD.md`: what to build, requirement IDs F1 to F12, acceptance criteria
3. `docs/SPEC.md`: how to build it (architecture, rules, signing, security, testing)
4. `docs/DESIGN.md`: tokens, components, screen map; the design files are in `design/claude-design/project/`
5. `docs/PLAN.md`: tasks with IDs, owners, Definition of Done
6. `api/openapi.yaml`: the API contract; `docs/schema.sql`: the data model

Source-of-truth order when they disagree: `api/openapi.yaml` (shapes), `docs/schema.sql` (data), `docs/SPEC.md` (behaviour), `docs/DESIGN.md` (look and copy). Point out the disagreement to the human; do not silently pick one.

Work on **one task ID** from `docs/PLAN.md` at a time. Before coding, list the files you will create or change and the tests you will add.

## 2. Git: agents commit and push only when the human asks
- Run `git commit` and `git push` **only when the human explicitly asks in the session**. Commit under the human's git identity, one commit per task, with a message that follows the format below. Never commit secrets, `.env` files or `.keys/`.
- **Never run** `git tag`, `git merge`, `git rebase`, `git reset --hard`, `git cherry-pick`, `git stash drop`, `git push --force`, `gh pr merge`, or anything that rewrites history.
- Always allowed: `git status`, `git diff`, `git log`, `git show`, `git branch --list`.
- **Never add AI attribution anywhere**: no `Co-Authored-By` lines for AI, no "Generated with", no session links, no AI signatures in commit messages, pull request text, code, docs or files.
- When you finish, print: a short summary, the list of changed files, how you tested, and the commit message (suggested to the human, or used when asked to commit) in this format: gitmoji + imperative English sentence about the real change (for example `✨ Add Google sign-in with campus domain allowlist`). No task-number-only messages.
- The human adds the module to the README "AI assistance" table; remind them in your summary.

## 3. Final Day features
F7 (paste-to-post), F8 (informant consent) and F9 (funding goals) were first reserved for the Final Day session. On 27 Nov 2026 the team confirmed that the organisers allow finishing the whole application before Final Day, so they may be built now. Each stays behind its feature flag (`FEATURE_PASTE_TO_POST`, `FEATURE_CONSENT`, `FEATURE_FUNDING`) and is specified in SPEC Section 14 and `docs/FINAL_DAY.md`.

## 4. Engineering rules
- **The API decides.** Enforce every permission and business rule in the Go API (`apps/api`). The web app mirrors rules only for UX.
- **Contract first.** Change `api/openapi.yaml` before a handler or a screen that depends on it, then run `pnpm --filter web gen:api`.
- **Never edit verified or signed data in place.** Agreements and log entries are versioned (SPEC 8.5, 8.6).
- **Crypto:** only Go standard library `crypto/ed25519`, `crypto/mldsa`, `crypto/sha256`, `crypto/rand`. Check APIs with `go doc` before use. Never hand-roll crypto, never log keys, never store private keys in the database or the repo. A signature set is valid only if Ed25519 **and** ML-DSA-65 both verify.
- **SQL:** pgx with `$n` parameters only. Never build SQL from user input. Sort and filter columns come from a whitelist.
- **Go layering:** `domain` imports nothing from other layers; `usecase` depends on ports; `repository/postgres` implements ports; `delivery/http` maps DTOs and errors (SPEC 6.1).
- **No code comments.** Names, small functions and tests explain the code. Decisions go in `docs/`, not in comments.
- **Tests with every change** at the level SPEC Section 17 asks for. Put the requirement ID in test names (`TestVerify_F5_7_CannotVerifyOwnEntry`). Do not weaken or skip a failing test to make CI pass.
- **Dependencies:** do not add a new dependency unless SPEC Section 4 lists it or the human approves it.
- **Secrets and data:** never read or print `.env` files or `.keys/`; never commit secrets; demo data is synthetic only (SPEC 16); no real student data, ever.

## 5. UI rules
- Build screens from `apps/web/src/components` and the tokens in `apps/web/src/styles/globals.css`. **Do not copy `.dc.html` markup or class names into the app.** Read the `.dc.html` for layout, spacing, states and copy, then rebuild it with our components.
- Only token colours, sizes and radii. No raw hex values in components.
- Copy is English, sentence case, word for word from the design unless DESIGN Section 8 says otherwise.
- Every list has empty, loading and error states. Every input has a visible label. Errors show text and an icon. Focus is always visible. Touch targets at least 44 px. Respect reduced motion.
- Check each screen at 1440 px and 390 px.

## 6. Writing rules (code, UI copy, docs, messages)
- English for code, identifiers, docs and commit messages. The UI is bilingual: Indonesian (default) and English, with every string in both dictionaries under `apps/web/src/i18n/`.
- Never use the em dash character. Use commas, colons, parentheses or two sentences.
- Dates `28 Oct 2026`, times `16:42 WIB`, money `Rp2.700.000`.

## 7. When unsure
Stop and ask the human with one clear question, or finish the safe part and list the open question in your summary. Do not guess at security, permissions, signing or data retention.
