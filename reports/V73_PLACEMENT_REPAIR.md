# V7.3 placement recovery

## Change

Added overlapping right-panel rank scans and evidence-only clustering. OCR candidates are merged by rank and scan location; an observed narrow double-stem glyph can propose rank 11 when OCR sees only a single 1. The visual detector measures a wider vertical band with an antialias-tolerant threshold. Overlapping OCR reads retain the strongest confidence instead of averaging a clipped low-confidence crop into a clear read. Candidate ranks still require observed OCR or a rank-glyph shape; gaps in rank order are never filled. Duplicate or colliding labels remain rejected.

## Same-input pair coverage

| Pair | V7.2 union | V7.3 union | False groups |
|---:|---:|---:|---:|
| 1 | 12/12 | 12/12 | 0 |
| 2 | 11/12 | 12/12 | 0 |
| 3 | 11/12 | 12/12 | 0 |
| 4 | 11/12 | 12/12 | 0 |
| 5 | 11/12 | 12/12 | 0 |
| 6 | 11/12 | 12/12 | 0 |

All six pairs recover the 12 visible placements in the two-screenshot union. V7.3 produced 0 placement groups outside the AI-assisted reference's 1–12 ranges. Pair-level scan observations and accepted/rejected reasons are retained in the private benchmark JSON. This is fixture regression coverage, not an independent accuracy estimate.

Pair-6 was rerun after the final confidence aggregation adjustment; V7.3 total is 72/72 visible pair-placement groups.

Regression tests cover ordered observations, missing labels, collision rejection, and clipped low-confidence neighbors.
