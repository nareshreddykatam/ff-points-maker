# Regression test report

## Automated checks

- TypeScript compiler API: 0 diagnostics across 126 project files.
- ESLint API: 144 files, 0 errors, 0 warnings.
- Prettier: all 15 changed source/documentation files passed formatting checks.
- Node test runner: 56 passed, 0 failed across 19 test files.
- Next.js production build API: completed successfully.

The normal `npm` shell launcher could not start the installed system Node executable in this Codex shell, which exited on a CSPRNG assertion. Checks were run through the working embedded Node runtime instead. The Next build initially inherited the embedded runtime's `--eval` argument; clearing that worker-only argument allowed the build to complete. No build output is represented as a deployment.

## Playwright/Chromium

- Local fixture flow: created a six-match, 12-team scrim, completed and submitted a 12-team match, exercised invalid values and submission gates, edited and recovered a saved result, and checked points/tiebreak order.
- Manual screenshot review: two local references switched; fullscreen and 180% zoom worked; selected evidence attached. No OCR/model assets loaded during manual scoring.
- Template intake and poster output: PNG/JPG intake stayed local; full 12-row PNG rendered and downloaded; low capacity, text overflow, and invalid mapping were rejected.
- Responsive sweep: 12 owner-workspace routes at 360, 390, 430, and 1280 px, plus `/admin` at those four widths. All responses were HTTP 200 with 0 horizontal overflows; `/admin` used the explicit local admin fixture role.
- Screenshots: 36 route screenshots at 360/390/430 px and four poster example screenshots at 390/1280 px are in `C:\Users\Naresh Reddy\Downloads\FF Points Maker - UI Review\screenshots\phase2`.

No database, RLS, production, or external service was changed. Persistent admin queue operations and the two-person approval path remain unverified because their required backend records and separate local approver session are not available in the fixture; see `MANUAL_WORKFLOW_TEST_REPORT.md`.

## Release state

The changes remain local on `codex/ui-integration`. No push, preview deployment, or production deployment was attempted.
