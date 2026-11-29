# FF Points Maker V7.1 — 2026-11-29

## Current implementation

V7.1 continues on `codex/v71-player-identity`, after commits `4d241db` and `0149fe4`. Production V7 has not been modified. The unrelated, pre-existing `.gitignore` edit remains unstaged.

- Match-specific active lineups use the existing registered roster. A match defaults only when exactly four starters are known; reviewers can explicitly swap a registered substitute into the active four. Selections persist in the browser draft and are used to constrain identity assignment and score proposals.
- Name recognition resolves exact IGN and registered alias evidence together as a one-to-one assignment within a squad. Repeated names and ambiguous aliases remain unresolved. OCR-similar suggestions remain human review only.
- Automatic draft assembly requires four unique active identities, confidence thresholds for names and row-aligned kills, and no duplicate assignment. These are provisional corrections; the existing review and audited approval flow remains the only way to accept results.
- Reviewer-corrected V7.1 results can be transferred to the existing recognition review draft RPC after the source captures and recognition records have been saved. The server action validates the payload. No separate result store or database migration was needed.
- Score calculations continue to use the existing scoring rules and confirmation gates. Incomplete rows, uncertain identities, or uncertain kills do not become complete published results.

## Local verification

The final local checks passed: `npm test` (35/35), `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, and `git diff --check`.

The V7.1 browser recognition flow processed the two Scrim129 match screenshots locally in Chrome: 2 images processed, 1 duplicate skipped, 5 placements, 20 name fields, 12 kill fields, 6 neural row regions, 13 CNN checks agreed, 8 unresolved items, and 2 conflicts. It produced 0 proposed players, 0 proposed teams, and 0 scored rows. No POST requests were made while processing; the local draft survived reload. This is an execution/regression check, not an accuracy result.

The existing synthetic browser regression also passed: real Tesseract extracted two names, two kill values, and placement from the browser-generated fixture; duplicate rejection, incomplete-draft safeguards, reviewed publication, and player standings all passed in the development environment. The generic `test:browser` script expects unauthenticated routes, while this development server redirects into the explicitly configured demo workspace, so that script's login assertion does not apply to this local configuration. A separate attempt to exercise the new substitute controls in the UI could not proceed after the server restart because the demo identity credentials were no longer present in that process environment. Unit coverage passes, but a browser-level substitute-swap check remains outstanding.

The local validation screenshot set is at `%TEMP%\ff-v71-129` (Scrim129). It contains three lobby images, two result images, and an aggregate reference table. The lobby images do not supply authoritative team-to-slot membership, and the aggregate table cannot ground-truth player identities or kill assignments. Therefore it cannot support a player-recognition accuracy claim or a full authoritative score comparison.

The original private V7 two-image benchmark pair was not found in the existing private QA folder or local configured environment. The Scrim129 screenshots were run on V7.1, but an identical-input V7 baseline extraction was not completed. No held-out test partition was opened or used. Until the original pair and verified roster/slot mapping are available, V7 versus V7.1 accuracy remains unmeasured. A local screenshot-processing run may be reported as an execution check only, not as a benchmark.

## Infrastructure and release status

- No database reset, migration, or production-data write was performed. Existing schema structures already support substitute flags and versioned match lineups.
- No production Telegram or public website action was taken.
- Git Credential Manager is configured, but its secure account listing and remote access checks fail in this Windows environment with access denied to `C:\Windows\system-commandline-sentinel-files`. GitHub CLI (`gh`) is not installed. No credential or token was read or displayed.
- The Vercel deployment listing request returned 403 Forbidden, and the Vercel CLI is not installed. The local `.vercel/project.json` still points to the existing `ff-points-maker` project. The branch was not pushed; no Vercel preview or production deployment was created. No successful push or deployment is claimed.
- The implementation adds no paid infrastructure; incremental recurring cost is ₹0.

## Secure GitHub sign-in

In PowerShell, run `git credential-manager github login` and complete the browser/device sign-in flow. Then run `git push -u origin codex/v71-player-identity`. Do not paste credentials into chat. After the branch is pushed, create and verify a preview before considering production release.
