# Template mapping report

The original detector was measured before code changes. It returned `needs_admin` for all 12 supplied images, detected no columns and did not reliably recover the table row intervals. It was not modified to accept these layouts. This is the safe outcome because table rules, logos, podium artwork and row fills create ambiguous geometry.

The V2 path uses explicit fractional field positions. Candidate mappings were created for:

| Template | Mapping coverage | Synthetic render | Outstanding review |
|---|---:|---|---|
| O1 Per match | 12 teams, 7 fields/team | Pass | Confirm whether Match is match number, whether Place is placement points, and whether Kills means raw kills |
| O2 T2 slots | 12 names across 4 × 3 slots; 12 optional logo boxes | Pass | Confirm left-to-right, top-to-bottom slot order and team-logo permission |
| O3 generic certificate | 1 team name banner; original logo placeholder preserved | Pass | Confirm banner meaning and certificate award wording |
| O5 overall standings | 3 podium entries plus 9 table rows; 12 teams exactly once | Pass | Confirm Match, Booyah, Kills and Place field meanings |
| O10 paid slots | 12 names across 4 × 3 slots; 12 optional logo boxes | Pass | Confirm slot reading order and team-logo permission |
| G1 crimson | 12 teams, six dynamic fields; printed ranks untouched | Pass | Confirm Place and Kills semantics |
| G2 electric blue | 3 podium names plus ranks 4–12; no duplicate podium rows | Pass | Confirm Booyah meaning; PP and KP remain distinct |

O4, O6, O7, O8 and O9 remain unmapped. O4 is a second overall podium design. O6 has a fixed “Winner’s Rank” phrase; O7 has fixed participation wording; O9 has fixed podium wording. O8 is a second per-match layout. No content was added to these files.

## Ordering and count checks

The candidate podium mapping consumes rows 1–3 only in the podium fields and rows 4–12 only in the lower table. The two slot mappings use 12 independent positions in the same 4 × 3 order used by the visible artwork. The crimson rank cells are preprinted and are not populated by dynamic text. The blue table contains only ranks 4–12; the first three team names appear in podium positions only.

All candidate field meanings that depend on header interpretation remain **not approved**. The sample data is visibly marked `SAMPLE TEAM` and is synthetic. It does not represent an organiser event, a private reference match, or actual app standings. No candidate is reported as Ready.
