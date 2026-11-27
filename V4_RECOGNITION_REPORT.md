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

## Competitive verification update

A second Tesseract digit pass uses a stricter yellow mask. Its output is retained separately, and a disagreement leaves the value unresolved. Agreement between masks does not count as independent verification.

| Metric                             | Correct | Incorrect | Uncertain | Missing |
| ---------------------------------- | ------: | --------: | --------: | ------: |
| Lobby slot labels (12 cards)       |       7 |         0 |         0 |       5 |
| First-place kills (48 fields)      |      46 |         0 |         1 |       1 |
| Pair suggestions (six known pairs) |       1 |         0 |         2 |       3 |

The previous result table is the single-pass baseline. Both runs used the same 15 supplied screenshots. Neither counted manual corrections. Names, placements and full match results lack complete independently reviewed annotations.

| Evidence under review                     | Observed failure and corrective action                                                                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lobby capture 13, slots 6 and 8           | Isolated recognizer emitted no valid label at the current crop. The earlier, taller crop read both labels. Compare multiple vertical card crops and require consistent position evidence before saving. |
| Lobby capture 15, slots 9, 10 and 11      | No valid slot label survived the crop. Card height and the scrolled starting offset remain suspects. Inspect the original pixels and derive the card boundaries before selecting digit crops.           |
| Capture 2, first place, lower-left kill   | The primary pass missed the visible 1. The second mask recovered it.                                                                                                                                    |
| Capture 3, first place, lower-right kill  | Both masks missed the visible 4. Inspect segmentation and character bounds before introducing any fallback.                                                                                             |
| Capture 9, first place, lower-left kill   | Primary pass read 10 for the visible 1. The second pass disagreed, so the review withheld the value. Inspect the connected components for neighbouring pixels before allowing a numeric proposal.       |
| Capture 11, first place, lower-right kill | The primary pass missed the visible 4. The second mask recovered it.                                                                                                                                    |
| Pair 2/5                                  | Neither run met the threshold for matched names and kills across two groups. Inspect the per-group name comparisons and right-column alignment.                                                         |
| Pair 4/8                                  | Neither run met the shared evidence threshold. Inspect all left-panel field candidates and recover absent kill crops.                                                                                   |
| Pair 6/7                                  | The stricter policy dropped the former suggestion below threshold. Trace which within-crop conflicts reduced support before changing pairing criteria.                                                  |
| Pairs 9/11 and 10/12                      | Both were suggested with conflicting kill evidence. Confirmation remains necessary.                                                                                                                     |

Hosted development rejects direct recognition submission without a review note. Browser verification confirmed that the publish button remains disabled after checking the team until a note is provided. No real match was published as part of this benchmark.

## Core automation continuation

The three lobby screenshots supplied all 12 slot labels after the layout crop changes. Eleven labels came from Tesseract. Slot 11 required two tall, narrow strokes in the label crop plus agreement from three neighbouring labels. The lobby reader returned 48 name candidates. In the annotated four-name sample from slot 1, one matched exactly and two matched after normalization. Three displayed names were corrected before confirmation. This sample does not estimate accuracy across the other 44 positions.

The isolated development scrim has six matches and 12 assigned teams. Slots 1 and 7 were reviewed and saved. Reloading showed their linked rosters. A real scoreboard proposed PNM PHANTOMS at placement 1 with individual kills 8, 3, 4 and 4. The review retained all four values. Hosted verification confirmed draft revision 1, placement 1, four lineup rows and 19 raw kills. The real draft was not published.

The bulk browser run suggested five of the six verified pairs and one false candidate. Three suggestions for genuine pairs displayed kill conflicts. Pair 4/8 lacked two corroborated OCR groups, and the unrelated 5/12 pair exceeded the current threshold with two groups and conflicting scores. Both cases need stronger structural grouping evidence before repeatable acceptance. A real 1/3 pair was explicitly associated with the selected match and both sources reloaded from private storage. Evidence conflicts and unresolved identity rows were retained. An end-to-end verified result from the paired evidence was not established.

The full 12-team roster, six verified match results, complete standings, player leaderboards and posters have not been accepted against independent ground truth. No accuracy above the measured samples is claimed.

## Competitive acceptance continuation

Reprocessed the same 15 supplied captures. The browser evaluated all 48 lobby name positions and all 66 result-image combinations. None of the six suggestions was assigned automatically.

| Metric                                           | Correct | Incorrect | Uncertain | Missing |
| ------------------------------------------------ | ------: | --------: | --------: | ------: |
| Lobby slot labels                                |      12 |         0 |         0 |       0 |
| Lobby name transcription, exact                  |       5 |         6 |        36 |       1 |
| Lobby name transcription, normalized text        |       7 |         4 |        36 |       1 |
| Pair suggestions against the six reference pairs |       6 |         0 |         0 |       0 |

Name coverage was 11/48 unopposed OCR values. The 36 fields with disagreeing transcriptions stayed in review. This benchmark uses a visual transcription pass and does not demonstrate identity accuracy. Decorative aliases and fully verified player identities are still pending. Slot 3's fourth name was missing. The lower-left footer can clip the fourth player of a bottom card, including slot 11 in the last capture.

The fixed left score crops recovered pair 4/8 with 18 of 20 similar digit shapes and only one corroborating OCR group. The previous unrelated suggestion 5/12 had 5 of 20 similar shapes and was excluded. All six true pairs had 16–20 supporting crops. The strongest unrelated candidate had 11 of 20. Four suggested pairs still had kill conflicts requiring review. No field was accepted based on image similarity.

Two more rosters were manually reviewed and linked to the isolated event. Slots 2 and 8 required three and two edits or manual fills respectively. The four linked rosters survived refresh. The original and corrected names in this run were recorded in a local correction log outside Git.

Placement, individual-kill and team-identification coverage outside the prior annotated sample remains unverified. The real event still lacks eight verified rosters, complete match drafts, and independently verified standings, leaderboard, Top Fraggers and poster outputs. No real results were published. Competitive second-person approval and field-level auditing across every publishing path remain pending.

Verification passed for 19 unit tests, all 14 linked pgTAP suites, 32 hosted Data API checks, the desktop and mobile browser regressions, lint, formatting, TypeScript and the production build. Chromium received the authenticated PNG attachment. Native file saving was unavailable.

## Player diagnostics and right-panel benchmark

The real lobby run retained all 48 positions in a private diagnostic archive and local HTML viewer. The archive includes 96 preprocessing attempts, 92 processed crops and 92 character-confidence traces. The other four attempts recorded rejection reasons. Both passes on slot 3 player 4 rejected the text bounds. Both passes on slot 9 player 1 reported insufficient bright-text contrast. The viewer shows every crop and reading. For other disagreements, decorative symbols, small glyphs and low-confidence characters remain diagnostic clues rather than proven causes.

| Metric                                | Correct | Incorrect | Uncertain | Missing |
| ------------------------------------- | ------: | --------: | --------: | ------: |
| Lobby slot labels                     |      12 |         0 |         0 |       0 |
| Lobby names, exact transcription      |       4 |         4 |        39 |       1 |
| Lobby names, normalized transcription |       6 |         2 |        39 |       1 |
| Screenshot pair suggestions           |       6 |         0 |         0 |       0 |
| Visible right-panel rank labels       |      60 |         0 |         0 |      12 |

Unopposed lobby name coverage decreased from 11 to 8 out of 48 positions. The new runs surface more candidate disagreements. Normalized transcription measures text agreement and cannot substitute for an independently verified identity benchmark. No manually reviewed values are counted as automatic successes.

All 12 match captures were processed individually for right-panel ranks. Rank 11 was missing from images 2 through 12. Rank 8 was also missing from image 8. Correct rank labels do not establish correct alignment of the corresponding player or kill rows. Full player, kill and team accuracy remains unmeasured. Pair suggestions stayed six out of six with no false match suggestions. The current UI still flags kill disagreements in pairs 2/5 and 6/7. Complete placement and kill reconciliation is pending for all six pairs.

The organiser confirmed players 3 and 4 for slot 3 and player 4 for slot 11. Those two rosters required eight reviewed fills. They were saved through the existing roster confirmation flow and brought the acceptance event to six linked rosters after refresh. The private correction log records the original form value and the source of each fill.

The development database now rejects unaudited submission on any match that already has recognition evidence. Hosted pgTAP forces the deferred check for a direct player-match RPC and the proper audited RPC. Field-level verification outside recognitions and optional second-person approval remain incomplete. No real match was published.

Checks passed for 19 unit tests, all 14 hosted pgTAP suites, 32 hosted Data API checks, lint, formatting, the production build and the V2 and V3 browser suites. Chromium received the PNG attachment. Native file saving remained unverified.

## Functional acceptance continuation

Restored the earlier lobby name scale and segmentation after the previous variant experiment reduced coverage. Source crops and candidate spellings are displayed in the same roster review. A local run using the new manifest runner detected 12 of 12 slots, correctly classified all 66 screenshot combinations, and read 60 of 72 right-panel rank labels. The six true pairs were suggested without false suggestions. The twelve omitted labels remain visible in their source crops, including rank 11 in images 2–12 and rank 8 in image 8. Visibility of the label does not imply visibility of every player row in that group.

The private manifest includes 13 historical manual fills as individual regression fields. Twelve remain conflicting and one remains missing in automatic OCR. Those outcomes are separate from the completed manual roster corrections. This run does not independently measure complete name transcription, match identity or full match coverage.

Reviewed aliases can map competing OCR strings to the same unique registered identity. Disputed eliminations remain blank and the identity requires review. Partial review edits are saved to a source's versioned recognition history. A real browser regression showed an incomplete draft retaining a blank kill on reload and requiring review before a verified synthetic match became eligible for publication.

The real acceptance scrim still has six linked rosters. No new real result was published. The remaining slots need confirmed names in a consolidated review, and the incomplete right-panel placements, identities and eliminations need source verification before six complete results can be submitted.

## Approval and review round

The OCR pipeline was frozen. The prior benchmark remains 12/12 lobby slots, 6/6 correct pair suggestions with zero false suggestions, and 60/72 readable right-panel rank labels. A two-image folder smoke test checked the benchmark import and reporting path. This is separate from the full benchmark.

The hosted synthetic competitive fixture verifies direct unaudited submission denial, submitter self-approval denial, a second authorised organiser's approval, pending score visibility, and identical scoring for manual and OCR-assisted submissions. The browser suites cover the reviewed publication path and authenticated PNG attachment delivery. The 72-team qualification, ranking, revision-related and poster database suites passed. These checks do not independently verify the real Top Fraggers output, all poster variants or the real six-match results.

The real acceptance scrim still requires confirmed rosters for slots 4, 5, 6, 9, 10 and 12, organiser assignment of the six screenshot pairs, and complete verified placements, identities and kills. No real result was published.

## Frozen OCR implementation closure

The last full real benchmark remains 12/12 lobby slots, 6/6 correct pair suggestions with no false suggestions, and 60/72 visible right-panel rank labels. OCR preprocessing was unchanged. No new real recognition accuracy is claimed.

A blank synthetic capture exercised the private shadow runner and returned five missing fields with zero coverage. Independent comparator tests check incorrect player assignment, placement, kills, points and ranking. Browser fixtures verified inline draft correction and reload, Top Fraggers ranking, submitted revision history, match and overall standings, and authenticated match, overall and Top Fraggers PNG attachments. All qualification and ranking database suites passed. Native browser file saving remains unverified.

The isolated real scrim still has six linked rosters. The organiser review queue contains the outstanding roster and match evidence. No real result was submitted or published.
