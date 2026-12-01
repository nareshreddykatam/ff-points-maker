# Manual workflow test report

## Verified by code and static checks

- Team total and player-wise entry are explicit modes.
- Text inputs retain the empty string rather than coercing blank to numeric zero.
- A team total requires an explicit nonnegative integer, including an explicit `0` if zero is intended.
- Player-wise entry blocks named players with blank kills; requires a name for nonzero kills; accepts a named player's explicit zero.
- Placement remains constrained to the existing 1–12 option list and placements saved by other teams are disabled. The existing server action remains authoritative.
- Final match submission retains the current all-participating-teams requirement, reason requirement, and optional screenshot requirement when strict approval is enabled.
- Template intake only accepts PNG/JPG up to 5 MB, stays browser-local, and sends uncertain layouts to “Setting up”.
- Rendering helper rejects fewer than 12 mapped rows, overflow, invalid dimensions, and invalid or overlapping mappings.
- Super Admin continues to pass through the existing role-checked layout; no new API or RLS policy was added.

## Browser verification

Playwright with installed Chromium captured `/login?notice=sign-in` at 360, 390, and 430 CSS pixels. Each response was 200 and `document.documentElement.scrollWidth <= innerWidth`.

The end-to-end interactions requested by the addendum—saving a team result, rejecting a duplicate, blocking blank player kills, accepting zero, restoring from storage, uploading and exporting a 12-row PNG, overflow rejection, and unauthorized admin denial—were not executed in an authenticated workspace. This worktree had no `.env.local` or `.env.demo.local`; the previously reported isolated test credentials were deliberately not reused. No database or test-event writes were made.
