# Design source

`claude-design/project/` is the export of the Claude Design canvas "PaperHouse UI" (90 files, 27 Nov 2026). It is the visual source of truth for the web app.

- Start with `Main.dc.html` (design system sheet) and `canvas.json` (every artboard with title, page and size).
- Screen codes: A public, B sign in and onboarding, C student, D project owner, E Final Day features, F admin, G system states. Files ending in `_m` are mobile (390 px).
- Shared parts: `Sidebar`, `TopBar`, `TabBar`, `PubBar`, `ProjectBody`, `AgreementDoc`, `NotifList`.
- `A1_Landing_v1*` are backups of an older landing page; ignore them.

How to use these files when coding: read [../docs/DESIGN.md](../docs/DESIGN.md). In short, read a screen's `.dc.html` for layout, states and copy, then rebuild it with the components in `apps/web/src/components` and the tokens in `apps/web/src/styles/globals.css`. Never copy the markup or its class names.

The shared stylesheet and images referenced as `/_blob/...` are not part of the export; every token value is written in DESIGN.md Section 2 and 3. To refresh this folder after design changes, export the canvas again and replace the folder in one pull request.

Do not edit these files by hand.
