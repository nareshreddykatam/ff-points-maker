# FF Points Maker local implementation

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

- Google OAuth is disabled in the development project. Enable the provider and configure its redirect allowlist before interactive sign-in and refresh testing. [Google setup](README.md#google-sign-in)
- Bootstrap a verified administrator only after the account is explicitly approved. [Super Admin procedure](SECURITY.md#initial-super-admin)
- The full tournament, Excel import, admin and staff workflows were covered at database or build level where applicable. Additional interactive browser coverage remains open.
- Public deployment was outside this task. Production readiness still requires live OAuth verification, operational monitoring, retention and recovery decisions.
