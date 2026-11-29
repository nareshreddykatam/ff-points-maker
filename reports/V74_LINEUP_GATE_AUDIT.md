# V7.4 lineup and scoring gate audit

## Findings

The V7.3 gate had two separate decisions mixed into the same “blocked” outcome. A match-specific lineup was considered confirmed only when `match_lineups` contained a saved row for that match/version. The event roster snapshot already held the registered starters and eligible substitutes, but an unchanged starting lineup did not create a match-specific record until it was explicitly reviewed. Separately, player-attributed draft creation required complete player identity evidence, even when the team and every kill-bearing row were otherwise supported.

The V7.3 report recorded 72 blocked groups. The overlapping reasons were: active lineup unconfirmed 72, uncertain player identity 67, confidence gate 40, unresolved team identity 30, conflicting kills 21, and missing kills 10. Those counts describe reason occurrences, not mutually exclusive groups.

## V7.4 behavior

`evaluateProvisionalGroups` now drives the score decision and its diagnostics in one pass. A team score can be calculated when placement is valid, one team has at least two unique high-confidence exact/alias identity anchors, all observed kill-bearing rows have one confident non-conflicting value, and there is no duplicate team assignment. A row with unresolved player identity stays in pending attribution; no player identity or absent-player zero is invented.

The evaluator reports hard `blockers` separately from review `warnings`. Missing player attribution and an unconfirmed lineup can remain warnings on a four-row provisional team score; missing/conflicting kills, insufficient team identity, duplicate assignments, or confidence failures prevent that score. For groups with fewer than four observed rows, a short lineup must be fully identified or explicitly confirmed; otherwise the unconfirmed-lineup condition blocks scoring. This prevents an OCR-missed row from being silently treated as a genuine short team. The split removes the prior diagnostic inconsistency where a group could be both “blocked” and score-eligible.

For a fully identified lineup, the evaluator distinguishes an unchanged starting lineup, registered substitutes, and a genuinely short observed lineup. An unknown or duplicated identity does not become a missing player or an assumed zero-kill player. The existing match-specific confirmation remains necessary for player-attributed automatic drafts and the audited result workflow; provisional team points remain visibly unverified.

## Controlled six-pair outcome

| Stage | Eligible team groups | Complete matches | Evidence status |
|---|---:|---:|---|
| A · recorded V7.3 workflow | 0 / 72 | 0 / 6 | Existing V7.3 blocker report for these six pairs |
| B · controlled lobby OCR roster with synthetic confirmation | 4 / 72 | 0 / 6 | Test-only confirmation; not organizer-confirmed |
| C · same roster with automatic lineup inference | 4 / 72 | 0 / 6 | AI-assisted lobby OCR; not independently verified |
| D · organizer-reviewed completion | 0 / 72 | 0 / 6 | Not run; no genuine organizer confirmation was available |

The four controlled provisional scores were pair 5 placements 2 and 4, and pair 6 placements 3 and 4. All four had player attribution pending. The live application UI on the available isolated workspace fixture proposed zero teams and displayed zero provisional scores because that fixture did not contain matching registered player names for these screenshots. The controlled results therefore demonstrate the team-level scorer’s behavior; they are not defensible official or organizer-confirmed standings.

See [V74_BLOCKER_COMPARISON.csv](V74_BLOCKER_COMPARISON.csv) for all 72 groups and overlapping hard blockers/warnings. See the private `V74_PROVISIONAL_RESULTS.json` for per-group details.

For stage C, the overlapping hard-blocker occurrences across 72 groups were: unresolved team identity 67, duplicate assignment 34, conflicting kills 21, missing kill 10, confidence gate 1, and unconfirmed short lineup 1. Review warnings were missing/uncertain player identity 72 and active lineup unconfirmed 71. Stage B had the same score-eligible count; its synthetic confirmation removed the active-lineup warning where a team could be assigned, but it did not resolve missing identities or kill conflicts. The recorded V7.3 baseline had active lineup unconfirmed 72, identity 67, confidence gate 40, unresolved team 30, conflicting kills 21, and missing kills 10. All are overlapping counts, not a partition.

## Safeguards and scope

No scoring formula, audited save, independent approval, or official publication condition was weakened. No database migration or write, model training, production action, or held-back image access was performed. The detailed numerical results and organizer review remain in the private evaluation workspace.
