# FF Points Maker V7.1 — 2026-11-29

## Current implementation

V7.1 continues on `codex/v71-player-identity`, after commits `4d241db` and `0149fe4`. Commit `03cc2d6` added the lineup and identity workflow. Browser verification found that the audited transfer callback dropped corrections and lineup arguments; commit `4728f44` fixes that handoff. Production V7 has not been modified. The unrelated, pre-existing `.gitignore` edit remains unstaged.

- Match-specific active lineups use the existing registered roster. A match defaults only when exactly four starters are known; reviewers can explicitly swap a registered substitute into the active four. Selections persist in the browser draft and are used to constrain identity assignment and score proposals.
- Name recognition resolves exact IGN and registered alias evidence together as a one-to-one assignment within a squad. Repeated names and ambiguous aliases remain unresolved. OCR-similar suggestions remain human review only.
- Automatic draft assembly requires four unique active identities, confidence thresholds for names and row-aligned kills, and no duplicate assignment. These are provisional corrections; the existing review and audited approval flow remains the only way to accept results.
- Reviewer-corrected V7.1 results can be transferred to the existing recognition review draft RPC after the source captures and recognition records have been saved. The server action validates the payload. No separate result store or database migration was needed.
- Score calculations continue to use the existing scoring rules and confirmation gates. Incomplete rows, uncertain identities, or uncertain kills do not become complete published results.

## Local verification

The final local checks passed: `npm test` (35/35), `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, and `git diff --check`.

The V7.1 browser recognition flow processed the two Scrim129 match screenshots locally in Chrome: 2 images processed, 1 duplicate skipped, 5 placements, 20 name fields, 12 kill fields, 6 neural row regions, 13 CNN checks agreed, 8 unresolved items, and 2 conflicts. It produced 0 proposed players, 0 proposed teams, and 0 scored rows. No POST requests were made while processing; the local draft survived reload. This is an execution/regression check, not an accuracy result.

The targeted Playwright workflow passed in the isolated development workspace. It registered four starters and one substitute, verified the default active four, swapped in the substitute, recognized a generated scoreboard fixture, transferred four reviewed rows to the audited match editor, and confirmed the `Publish match` control remained disabled. The same match view had no horizontal overflow at 320, 360, 390, 430, 768, or 1440 pixels. This verifies the workflow only; the generated names and kills are synthetic and do not measure recognition accuracy.

The broader `npm run test:browser:demo` Chromium regression passed: six responsive breakpoints, template navigation and reload, scrim creation and six-player scoring, screenshot reload and zoom, saved player defaults, PNG export, and platform admin. It writes synthetic QA records to the isolated `ff-points-maker-dev` project. No production records or real messages were touched.

The local validation screenshot set is at `%TEMP%\ff-v71-129` (Scrim129). It contains three lobby images, two result images, and an aggregate reference table. The lobby images do not supply authoritative team-to-slot membership, and the aggregate table cannot ground-truth player identities or kill assignments. Therefore it cannot support a player-recognition accuracy claim or a full authoritative score comparison.

The original private V7 two-image benchmark pair was not found in the existing private QA folder or local configured environment. The Scrim129 screenshots were run on V7.1, but an identical-input V7 baseline extraction was not completed. No held-out test partition was opened or used. Until the original pair and verified roster/slot mapping are available, V7 versus V7.1 accuracy remains unmeasured. A local screenshot-processing run may be reported as an execution check only, not as a benchmark.

## Infrastructure and release status

- No database reset, migration, or production-data write was performed. Existing schema structures already support substitute flags and versioned match lineups. Browser QA created uniquely named test records and uploaded its synthetic fixture only to the isolated development project.
- No production Telegram or public website action was taken.
- GitHub read access confirms remote branch `codex/v71-player-identity` at `03cc2d6`. The follow-up fix `4728f44` is committed locally but could not be pushed: Git Credential Manager cannot access its Windows prompt path, and the push had no interactive TTY. GitHub CLI (`gh`) is not installed. No credential or token was read or displayed. `.gitignore` remains unstaged.
- Vercel confirms the existing `ff-points-maker` project is Git-linked to `nareshreddykatam/ff-points-maker` on the Hobby plan. Its automatic branch preview can deploy the current local branch after its latest commits reach GitHub. No preview was created because the remote branch still points to `03cc2d6`, which omits the tested transfer fix. No production deployment was created. The existing production site remains untouched.
- The implementation adds no paid infrastructure; incremental recurring cost is ₹0.

## Release steps

Push the latest local branch commits (including the tested transfer fix `4728f44`) using an already authenticated GitHub Desktop session (`Push origin`) or another interactive Git client; the Codex shell cannot access the Windows credential prompt. After the push, Vercel's Git integration should create a preview automatically. If it does not, open Vercel Dashboard → `nareshreddykatam's projects` → `ff-points-maker` → `Deployments` → `Create Deployment`, select branch `codex/v71-player-identity`, confirm the source is the latest branch commit, and leave the target as Preview. Verify that preview on desktop and mobile before promoting or merging it to production.
