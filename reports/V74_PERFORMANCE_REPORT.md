# V7.4 browser performance report

## Method

Playwright with local Chromium opened the existing isolated-workspace scrim UI, registered the three original lobby screenshots once, then processed the two original result screenshots for each of the six arbitrary pair IDs. OCR, ONNX checks, and draft saving ran in the browser. Draft saves were browser-local. The request guard observed zero POST/PUT/PATCH/DELETE requests.

## Measured timings

- Lobby registration recognition: **6.679 s** for three screenshots.
- Pair 1 result recognition: **24.848 s**.
- Pairs 2–6 warm result recognition: **22.767, 23.450, 23.722, 21.149, and 23.946 s**; mean **23.007 s**, median **23.450 s**.
- End-to-end result UI flow (select, recognize, save): **21.814–25.512 s** across the six pairs.
- The browser local cache was reused for pairs 2–6. If the same lobby OCR work were repeated once for each later pair, the measured initial registration cost implies about **33.395 s** of avoided OCR time over those five pairs. This is an estimate from one registration run, not a separately repeated control run.

The six-page scripted path used 39 direct UI actions: six recognition-panel opens, seven mode selections, seven file selections, seven recognition starts, seven local draft saves, and five lineup-disclosure opens for cache-status verification. Navigation requests are not counted as user actions.

## Processing and outcome

All 12 result screenshots were processed. Individual screenshots yielded 10–11 detected placement groups. The paired merge evaluator produced 12 placement groups in each pair, including placement 11 for all six pair unions. The live app fixture had no matching registered player names, so its actual UI could not establish safe pair linkage: it displayed 11 placements per match, zero proposed teams, and zero provisional team scores. Controlled offline scoring with the AI-assisted lobby OCR roster yielded four provisional groups, all with player attribution pending; no complete match was produced.

The dataset was used previously during V7 development, so these timings and outputs are regression measurements, not independent accuracy evidence.
