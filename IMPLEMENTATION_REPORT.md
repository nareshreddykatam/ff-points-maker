# FF Points Maker local implementation

## V3 screenshot recognition

V3 registers reusable team rosters and preserves event snapshots when players transfer. Match screenshots enter a private, deduplicated review queue. The organiser can approve an individual draft, apply validated results together, or submit a complete match through the existing scoring workflow.

Tesseract.js was chosen for a self-hosted browser workflow without a separate OCR service. PaddleOCR would require an additional local inference runtime. A hosted vision service would introduce credential, cost and data-transfer requirements. This selection was architectural and is not a comparative accuracy benchmark.

The Chromium test used one synthetic scoreboard. It identified both registered players, recovered both kill counts from isolated score cells, recovered the placement, rejected identical bytes, and published nine points under the existing rules. Genuine Free Fire and Free Fire MAX screenshots are still required to measure accuracy and validate the layout heuristics. Native Android and iOS PNG saving are also pending device tests.

The V3 Cloud checks passed 16 new pgTAP assertions and 32 hosted access checks. The V2 browser regression passed, including the manual fallback, XLSX import and export, advancement, poster attachment and the separate administration area.

## V2 redesign

V2 adds the mobile workspace shell, event cards, creation wizards, searchable team editor, six-player scoring, private screenshot preview, responsive standings, a template gallery, an authenticated PNG attachment, and separately scoped platform administration.

The reported React `use()` error could not be reproduced during the initial public-route checks. The gallery now fetches authorised data on the server and uses synchronous state on the client. Direct access, navigation, refresh and repeated visits passed across five Chromium viewport widths.

The V2 browser suite also passed the mobile screenshot and results workflow, remembered player names and reset new-match kills, XLSX import and export, tournament approval and advancement, and the separate administrator entry. Chromium received the PNG attachment. The desktop file save and native mobile share sheet still require a manual acceptance check. See [TESTING.md](TESTING.md).

The release checks passed with six unit tests, 25 hosted Data API checks and 92 assertions in 12 pgTAP suites. The 72-team advancement fixture still advances 36 teams. A production process started with the demo variables rejected both demo endpoints and redirected anonymous dashboard and administration requests to sign-in. The production build, lint, formatting and TypeScript checks passed.

Firefox was unavailable on this host. Mobile viewports were emulated in Chromium and do not verify a native mobile share sheet. The tournament wizard creates the draft roadmap atomically. Organisers connect group-specific advancement routes in the workspace before publication.

## Direct dashboard update

The development server opens the dashboard at `http://127.0.0.1:3002` and provides owner, staff and demo-scoped Super Admin roles from the sidebar. It uses the same Supabase sessions, RLS and permissions as the regular application. The production binary rejected demo access even when launched with the demo variables.

Migration `20261126001000` restricts demo administration and invitations at the database level. The XLSX export provides a real workbook with formula-like cells written as text. The browser round-tripped a workbook through the tournament UI and verified the two exported team names after allocation.

The local browser test covered desktop, tablet and mobile views, the three demo roles, tournament scoring and qualification, scrim screenshot upload, result drafts, standings, settings and history. It captured and validated the 1920×1080 PNG produced by pressing Download PNG. The operating system's file-save behavior is a separate acceptance check because headless Chrome canceled ordinary downloads in this environment.

## Application

The local release implements the protected dashboard, profile settings, scrim and tournament scoring, team and organisation management, tournament roadmaps, qualification, poster exports and platform template administration. RLS scopes reads to the current actor. Sensitive writes use database RPCs with explicit permission checks.

Cloud migrations `20261126000100` through `20261126000900` were applied to `ff-points-maker-dev` in Mumbai. The website runs on loopback. No deployment, database reset or paid resource was used.

## Verification

- Production build, TypeScript, lint, formatting, Node unit tests and dependency audit passed.
- Hosted anonymous Data API checks passed across 21 tables.
- All 10 Cloud pgTAP suites passed, totaling 77 assertions across identity, tenant and Storage policies, score revisions, tournament slots, qualification retries, restricted templates and admin access. The 72-team fixture advanced exactly 36 distinct teams.
- Chrome passed desktop and mobile login and route guards. A disposable Supabase Auth account verified the signed-in dashboard, profile, scrim creation, private screenshot upload, drafts, submissions, cumulative standings, mobile layout, admin denial and logout. The fixture account, event and screenshot were removed.
- The poster preview generated a valid 1920×1080 PNG. Headless Chrome canceled both its file save and a plain-text download control, so browser-managed saving still needs manual confirmation.

## Release gates

- Google OAuth stays disabled for the local demo. Configure it only if interactive sign-in is reinstated. [Google setup](README.md#google-sign-in-for-future-authenticated-deployments)
- Bootstrap a verified administrator only after the account is explicitly approved. [Super Admin procedure](SECURITY.md#initial-super-admin)
- The full tournament, Excel import, admin and staff workflows were covered at database or build level where applicable. Additional interactive browser coverage remains open.
- Public deployment was outside this task. Production readiness still requires live OAuth verification, operational monitoring, retention and recovery decisions.
