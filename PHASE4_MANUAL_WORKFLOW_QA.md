# Phase 4 manual workflow QA

## Environment

Local owner-role fixture at http://127.0.0.1:3011. Its banner states that changes stay in temporary local JSON and are not saved to Supabase. Synthetic event: “Phase 4 Manual QA 2026-12-03”.

## Verified through the UI

- Created a 12-team, six-match scrim. All six match entries remained complete after a fresh route load (6/6).
- Match 1 rejected a blank team kill total and blank kills for a named player, accepted an explicit zero, prevented duplicate placement selection, and showed calculated score previews.
- One playerwise result row used two named players (2 and 1 kills) and rolled up to three team kills. Remaining rows used explicit team totals.
- All six matches were entered with unique placements. Synthetic standings reflect configured placement and kill points and sort by total points, raw kills, Booyahs, placement points, then team name.
- Manual score entry did not request OCR assets, ONNX models, Tesseract, or OCR workers.
- Owner-role request to /admin returned 404.

## Limitations

The fixture uses temporary local JSON, not hosted persistence. Tournament creation did not complete in the automated browser run and remains unverified. No production messages, hosted writes, migration, push, or deployment occurred.

Screenshots and downloaded poster evidence are outside the repository at `C:\Users\Naresh Reddy\Downloads\FF Points Maker Phase 3 Private Review\phase4_acceptance`.
