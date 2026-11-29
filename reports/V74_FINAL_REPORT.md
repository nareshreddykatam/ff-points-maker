# V7.4 implementation and evaluation report

## Completed

- Added a shared provisional-scoring evaluator that separates team-level draft points from player attribution and distinguishes hard blockers from review warnings.
- Kept strict audited scoring, independent approval, and official publication safeguards unchanged.
- Reused the existing persistent roster schema and added browser-local caching of lobby OCR evidence across matches, keyed by roster fingerprint.
- Added tests for unchanged starters, pending attribution, missing/conflicting kills, short lineups, substitutes, and duplicate assignments.
- Added six-pair Chromium benchmark and controlled stage comparison tooling.

## Actual results

- **Placement groups:** the overlap-aware pair evaluator returned 12/12 groups for each of the six screenshot pairs, including placement 11 in all six unions. Each original screenshot individually yielded 10–11 groups.
- **Live application:** the available isolated-workspace fixture did not contain matching registered player identities. Chromium therefore observed 0 proposed teams and 0 provisional scores in the live UI; the safe pair-link check left 11 placements visible per match.
- **Controlled stage B/C:** four of 72 groups became provisional-score eligible (pair 5 placements 2 and 4; pair 6 placements 3 and 4). All four had player attribution pending. There were zero complete provisional matches, zero genuine organizer-reviewed groups, and zero verified/published results.
- **Diagnostics:** V7.4’s 72-group report counts hard blockers separately from warnings; reasons overlap. The CSV contains every pair/placement group.
- **Roster OCR:** the controlled roster contained 41 candidate names mapped to 12 slots; seven of 48 expected starter slots had no name candidate at the 50-confidence cutoff. These are AI-assisted proposals, not confirmed roster truth.
- **Privacy and safety:** all six screenshot pairs ran in local Chromium; the request guard observed no non-read requests. No database writes, model training, deployment, production change, or held-back dataset access occurred. Private OCR output and review files remain outside the repository.

## Checks

- TypeScript: passed.
- ESLint: passed.
- Node test suite: 53 passed, 0 failed.
- Chromium: six pairs completed; lobby evidence was cached after pair 1.

## Remaining evidence needed

The available shared fixture lacks the matching confirmed player registry, and no organizer has confirmed the OCR roster or unresolved screenshot fields. Accordingly, the controlled four provisional scores are not claimed as defensible real standings. No recognition accuracy or verified-result improvement is claimed. The private per-group result is `V74_PROVISIONAL_RESULTS.json`; the compact organizer review is stored beside it in the private evaluation workspace.
