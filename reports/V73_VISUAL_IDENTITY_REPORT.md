# V7.3 visual player identity evaluation

The dashboard now stores lobby name-crop shape signatures locally and compares result-row signatures with registered roster templates. It combines normalized OCR similarity and shape similarity, uses global one-to-one assignment across result rows, and keeps visual/fuzzy matches review-only. Template data remains browser-local; it is not transferred into audited scoring automatically.

| Pair | Exact-name templates | OCR-only assigned rows | Visual-only assigned rows | Hybrid assigned rows | Integrated team proposals | Integrated player proposals |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 41 | 32 | 0 | 26 | 9 | 27 |
| 2 | 41 | 21 | 0 | 16 | 6 | 18 |
| 3 | 41 | 21 | 0 | 12 | 7 | 17 |
| 4 | 41 | 22 | 0 | 17 | 6 | 16 |
| 5 | 41 | 21 | 0 | 17 | 7 | 19 |
| 6 | 41 | 24 | 0 | 19 | 7 | 19 |

The roster inputs are organizer roster proposals with lobby names marked approximate; the screenshots and slot mapping have not been independently confirmed. Agreement with these proposals therefore does not establish identity accuracy. Changed-lineup and substitute names remain unresolved; no player or kill has been assigned merely to complete a team.

## Identity ablation result

At conservative acceptance thresholds, visual-only matching proposed 0 result rows; the normalized shape similarity remained below the identity threshold because lobby and result font/crop treatments differ. OCR-only proposed 141 rows, while the hybrid ablation proposed 107; hybrid did not improve coverage on this fixture. No threshold was loosened to create unsupported identity suggestions. Keep visual matches as review evidence until organizer-confirmed identity pairs are available.
