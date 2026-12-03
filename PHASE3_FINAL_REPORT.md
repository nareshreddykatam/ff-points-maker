# FF Points Maker Phase 3 — final report

## Completed locally

- Inspected the current v1 poster renderer, mapping detector, admin actions, organiser gallery, Supabase migrations, storage bucket and generated-template fixture UI.
- Safely inventoried ten organiser designs and two generated templates. The separate GFX archive duplicates the ten organiser files by SHA-256. Extensionless PNGs were decoded only in review copies; originals and archives were preserved outside the repository.
- Benchmarked the existing detector against all 12 images before changing code. It returned `needs_admin` for every design and produced no semantic column mappings. The detector was left unchanged.
- Added a backward-compatible, versioned V2 mapping schema for tables, podium plus table, slot lists and certificates; added image/logo placements and a renderer that rejects missing required fields, overflow and over-capacity rows.
- Added a feature-flagged Super Admin visual editor, image overlay, sample fit check and review decision. Added a private organiser upload action and gallery status/preview path, supported by two additive local migration files and a new pgTAP security test.
- New organisation ownership uses a restrictive foreign key so organization deletion cannot cascade into deleting organiser templates.
- Generated and visually inspected six required private sample PNGs, plus a generic certificate candidate. They use synthetic QA values, remain outside the repository, and are not official data. No template is marked Ready by these outputs.
- Added private-safe reports and mapping/detection comparisons. Added multiple screenshot references only as a future additive backend proposal; no screenshot schema was changed.

## Verification results

- Poster detector and V2 mapping tests: 6 passed, 0 failed.
- V2 renderer on actual supplied template pixels: six required templates rendered successfully. Capacity 13/12 was rejected; a very long name was rejected; missing raw kills was rejected; numeric zero rendered as zero.
- TypeScript: 0 diagnostics.
- ESLint on changed application files: 0 messages.
- Prettier check on changed application files: 0 failures.
- Local browser route checks: not run. The app server could not be started by the available process launcher. Playwright was used directly with Chromium to run the V2 renderer on the original private image pixels, not to claim an application-route pass.
- Production build: not verified. The embedded Next build worker exited with code 9 because the runtime’s inherited `NODE_OPTIONS` included a disallowed `--eval` flag. The normal process launcher also reported a missing module. No retry through a known-failing launch path was performed.
- Supabase migration tests and RLS checks: not run; migrations remain local and unapplied.

## Pending before actual production use

1. Apply and test the two additive migrations in a disposable local Supabase database, then verify owner/admin/storage isolation.
2. Run the application browser workflow at 360, 390 and 430 px, and desktop, after a working local server runtime is available.
3. Confirm ambiguous organizer headings (Match, Place, Kills and Booyah) before approving those mappings.
4. Verify the exact app-data fields and sample render with an authorized six-match, 12-team event; no Supabase credentials or real event fixture were available here.
5. Confirm production build and existing manual-scoring regressions before any deployment.

## Runtime and privacy

The intended local fixture URL is `http://127.0.0.1:3011`. Use `FF_APPROVED_UI_ENABLED=1` for the approved template workflow; the local-only fixture also needs `FF_LOCAL_UI_FIXTURE=1` and `FF_LOCAL_UI_FIXTURE_ROLE=admin`. These flags were not activated on any hosted deployment. There is no running local URL from this turn because server startup failed.

Private input archive copies, originals, contact sheets and QA PNG outputs are under the local private review directory `Downloads/FF Points Maker Phase 3 Private Review/`; they are not in Git. No hosted DB was modified; no public deployment, paid service, real score publication or secret use occurred.

Branch: `codex/ui-integration`. This report and non-sensitive implementation files are included in the local Phase 3 commit; see the repository HEAD for its exact hash.
