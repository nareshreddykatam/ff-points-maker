# V4 real screenshot baseline

The supplied images are private local inputs. The reference numbers below follow the order in the request. Result pairs were checked visually using the entire repeated five-block left panel, including player names and elimination values. Match chronology remains unknown.

| Result references | First-place player kill counts, read by row from left to right |
| ----------------- | -------------------------------------------------------------- |
| 1 and 3           | 8, 3, 4, 4                                                     |
| 2 and 5           | 3, 1, 1, 5                                                     |
| 4 and 8           | 1, 5, 4, 3                                                     |
| 6 and 7           | 4, 5, 4, 3                                                     |
| 9 and 11          | 3, 2, 1, 4                                                     |
| 10 and 12         | 0, 2, 1, 3                                                     |

Lobby reference 13 shows slots 5–8, reference 14 shows slots 1–4, and reference 15 shows slots 9–12. The spectator overlay partly occludes the bottom-left cards. The right result panels scroll independently, with clipped rows near the panel edges.

This is a partial manual baseline. Automated recognition accuracy, timing, and manual correction counts have yet to be measured.

## Browser OCR benchmark

Chrome at 390 × 900 processed the 15 supplied captures locally. The input files stayed on the workstation. These measurements cover only the annotated fields and count no manual corrections as successes.

| Metric                                         | Correct | Incorrect | Uncertain | Missing |
| ---------------------------------------------- | ------: | --------: | --------: | ------: |
| Lobby slot labels, 12 visible cards            |       7 |         0 |         0 |       5 |
| First-place kills, 48 visible fields           |      44 |         1 |         0 |       3 |
| Pair suggestions, six visually confirmed pairs |       3 |         0 |         1 |       2 |

The fourth suggested pair had conflicting kill evidence and is counted as uncertain. Bulk pairing emitted no candidates outside the manual baseline. This does not demonstrate complete merge accuracy. The lobby name and scoreboard name fields lack fully annotated ground truth. Placements 1–5 are positioned by the expected layout and are not credited as independently recognized badges. Right-panel placement accuracy and automatic team identification remain unverified.

The three lobby screenshots took 0.84–0.86 seconds per image. The 12 result screenshots took 2.36–2.91 seconds per image. These elapsed times include browser interaction and worker initialization.

The OCR preview is separate from the existing audited result publisher. It currently neither writes rosters nor publishes scores. Existing private upload, reviewed publication and player standings passed the synthetic mobile regression.
