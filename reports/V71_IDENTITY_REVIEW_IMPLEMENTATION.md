# FF Points Maker V7.1 Identity Review — 2026-11-29

## Status

This is a limited V7.1 implementation checkpoint. Production V7 remains unchanged. The V7.1 branch is `codex/v71-player-identity`; local commit `4d241db` contains the changes described below. Pushing to GitHub failed because this Windows session has no GitHub credentials and no interactive prompt. No preview or production deployment was created.

## Change delivered

- Added a roster identity suggestion helper that ranks exact registered IGN, registered aliases, and OCR-similar names.
- Added optional team scoping and a bounded list of candidate suggestions.
- Added reviewer-visible suggestion controls to each recognized scoreboard row. A reviewer must choose a suggestion after checking the screenshot; fuzzy matches are never accepted automatically.
- Preserved the existing local-first draft and strict score completeness gates.

## Verification

- `npm test`: 31 passed, 0 failed (baseline was 28).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run format:check`: passed.
- `npm run build`: passed with Next.js 16.4.6.
- `git diff --check`: passed.

Added unit coverage for Unicode-normalized exact names, aliases, OCR confusables, similar-but-distinct identities, duplicate registered names, team filtering, and empty observations.

## Recognition evidence and limits

The previous V6.4 analysis found that incomplete or conflicting rosters and unresolved player-to-team associations were the major cause of zero fully scoreable rows. Existing validation screenshots can help with development, but the available lobby evidence does not establish an authoritative team-to-slot mapping. The original private V7 two-image pair is not configured in the local environment, so the reported V7 run could not be reproduced here. No accuracy or calibration claim is made. The 336-image held-out test partition was not opened or used.

This change supplies ranked human-review suggestions; it does not implement global one-to-one assignment, substitute-aware match lineups, a reviewed-correction transfer endpoint, or independent accuracy evaluation. These remain required before any recognition promotion.

## Data, deployment, and release

- No database migration, Supabase write, screenshot upload, webhook registration, or message publication was performed.
- No Vercel deployment was created. Production deployment must wait for successful browser regression/security checks on a preview and review of the V7.1 release candidate.
- Existing `.gitignore` user edits remain uncommitted and were not included in the V7.1 commit.
- Recurring infrastructure cost added: ₹0. The development change adds no external service or paid API.

## Next required steps

1. Restore GitHub authentication in the secure credential manager and push `codex/v71-player-identity`.
2. Build a preview and run the existing desktop/mobile recognition regression suite.
3. Supply the original V7 pair and a verified team-to-slot roster mapping for an honest same-match comparison; keep held-out test data untouched.
4. Implement and review the match-specific active lineup/substitute workflow, global assignment, and audited transfer of reviewer-corrected drafts before declaring the V7.1 objective complete.
