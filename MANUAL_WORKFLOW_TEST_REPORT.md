# Manual workflow test report

## Chromium scenario

Tests ran against the development-only local JSON fixture on `127.0.0.1:3011`; no credentials, hosted auth, Supabase requests, or production data were used.

- Created a scrim through the UI with six matches and 12 numbered team slots.
- Entered results for all 12 teams in Match 1. Blank/invalid team kills were blocked; a negative kill total was rejected with an explicit message. Placement options already used by another team were disabled.
- The review screen kept submission disabled until all 12 team results were complete and the verification reason contained at least eight characters. The complete local result was submitted.
- The initial points tie was resolved by the existing raw-kills tiebreak: Fixture Team 02 (4 kills) ranked above Fixture Team 01 (2 kills) at 12 points each.
- Edited Fixture Team 01 from 2 to 7 kills, saved a draft, reloaded the page, and recovered the saved placement and 7-kill value. The draft was then re-reviewed and submitted as a new revision.
- Added two local screenshot references, switched between them, opened fullscreen, set zoom to 180%, and attached the selected reference with the existing screenshot action. Additional references are temporary to the editing session; the result revision stores one screenshot path.
- Manual scoring made zero network requests for Tesseract, ONNX, or WASM assets during screenshot selection and scoring.

## Template workflow

- Uploaded synthetic PNG and JPG files through the local intake. Both previews stayed in the browser; uncertain geometry remained in “Setting up” and did not produce a Ready template.
- Generated a 12-row 1200 × 1000 PNG and verified the downloaded file (133,664 bytes, valid PNG signature).
- Confirmed expected rejection for an 11-row capacity, deliberately overflowing text, and overlapping/invalid column mappings.

## Responsive browser coverage

Playwright/Chromium captured the 12 application screens at 360, 390, and 430 px (36 screenshots) plus two poster examples at 390 and 1280 px. A 48-case sweep across the 12 owner-workspace routes at 360, 390, 430, and 1280 px returned HTTP 200 with no horizontal overflow; the separately protected `/admin` screen passed the same four widths using the explicit local admin fixture role.

The local personal-scrim fixture does not expose organization settings, so second-organiser approval could not be exercised end to end. Its existing server-side check and independent approval path were not changed. The Super Admin queue and template intake are still disconnected from a persistent backend by design; see `BACKEND_REQUIREMENTS.md`.
