# V8 continuation checklist

The manual workflow and dedicated admin login went live from 61ddc3e in Vercel deployment dpl_JzZoz5366vGFLoQ26HhHvPSRKZsH. The V8 branch builds locally. Chromium verified the local fixture at 390px with 12 teams and six matches, no date or time, tag search after refresh, a saved incomplete match, final nine played and three absent, zero kills and two End SS references retained after refresh. No recognition controls or mandatory reason field were visible in that fixture. The same persistence primitives passed hosted rollback tests independently. The existing Supabase project has additive migrations 20261205000100, 20261205000200 and 20261205000300. No further migrations were needed for that release.

## Manual workflow

- Re-run hosted rollback tests in supabase/tests/v8_manual_workflow.sql. They cover draft results, absence enforcement, ordinary completion without a user reason, and tag and absence isolation.
- Hosted Chromium verified 12 slots, nine played, three absent, draft and tag refresh, zero kills, two private images across independent Auth sessions, and no ordinary confirmation field or recognition requests. The synthetic event, account and three objects were removed. Verify duplicate tags and network retry across the remaining viewports.
- Switching, zoom, fullscreen, removal and replacement passed with hosted Storage, including persistence after refresh. The original binary is retained for audit when a reference is removed. A 1920 × 1080 standings poster downloaded and was visually checked. Thumbnail styling and full viewport coverage remain open.
- Include organiser, stage, schedule and game in home cards, tournament creation and applicable poster fields. Scrim scheduling is already optional and persists a local time labelled IST. Add remembered organiser details.
- Complete a clearly marked provisional standings view for incomplete matches. Preserve the approval and qualification gates. The V8 save RPC rejects completion with pending slots. Before retiring the legacy direct RPC paths, verify callers and enforce that invariant across every remaining completion path without breaking existing clients.

## Urgent standings release

- The hosted read-only standings migration 20261205123329 adds roster-first standings, actual Matches Played, pending and absent presentation, and separate completion progress. Official qualification continues to use approved results. The hosted rollback tests cover zero results, a one-team draft, zero-point participation, nine played and three absent, and six-match counts of 6, 5, 4 and 0.
- The organiser can export the same standings as PNG, Excel or CSV. Chromium verified the one-result, zero-result and varied MP examples at six viewport widths.
- GFX Templates has a dedicated platform route and uses the existing private artwork, mapping and versioning controls. Full global-upload verification, a category thumbnail gallery and hosted BGMI capacity remain open.

## Global GFX increment

- Migration 20261205125748 protects global draft and superseded artwork, checks explicit Super Admin publication, and requires reviewed mapped fields for each score row. The hosted rollback test exercises publication, explicit-role checks, active-version reads and unpublishing.
- The admin form accepts original PNG/JPEG artwork and creates a private draft on upload or replacement. The visual gallery uses published category-matched versions and short-lived artwork URLs. Chromium verified six viewport widths and visually inspected a 1920 × 1080 mapped fixture with all 12 teams and distinct MP values.
- Regular table mapping can repeat the first row at a chosen interval, preserving existing corrections. The admin Chromium fixture selected MP, copied the field to all 12 rows and rendered the validation sample.
- Full hosted browser acceptance with an authorised Super Admin and an independent normal organiser is still open, including real upload and publication screenshots. Remaining poster categories, BGMI hosted workflows and advanced event features also remain open.

## Event graphics increment

- Scrims can download a slot list from actual assignments. Team cards and introductions use the chosen event team, saved roster and substitute labels. Team certificates support an organiser-entered achievement. Tournament roadmaps show planned rounds, slots, matches and qualification places. The built-in Warheads graphic uses a three-team podium.
- Chromium downloaded and visually checked all six paths using isolated event fixtures. The gallery and preview passed at 320, 360, 390, 430, 768 and 1440 pixels. The upload-to-publication test with separate hosted Super Admin and organiser accounts remains open.

## Games and graphics

- Add a persisted game preset and a capacity strategy across scoring rules, placement validation, slots, tournament grouping, revisions, rankings, import and exports. Verify BGMI scoring conventions and label any preset configurable. Test Free Fire MAX and the 72-to-36-to-12 regression as well as 16-team BGMI events.
- Top Teams / Warheads, Highest Kill Teams and Highest Placement Points Teams now render from authorised overall standings, with a built-in layout, accent controls and HD PNG export. Chromium downloaded and visually verified all three in a synthetic fixture at 390px. Ranking uses total points, raw kills or placement points respectively, preserving official standings order for ties.
- Complete the remaining Graphics Studio categories and enhancements in the V8 specification with scoped match or stage data, correct ranking by raw kills or placement points, native-resolution downloads, original layouts and template approval tests.
- Reusable registered team cards now export to versioned JSON and can be imported through the existing roster confirmation flow. Chromium verified the file round trip into the import preview. Event portability, certificate bulk export, source-preserving event merges, registration approval and audited score adjustments remain open.
- Hosted BGMI still needs coordinated changes to the 12-team capacity, slot, placement and scoring-rule constraints plus the affected creation, scoring and qualification workflows.

## Admin and release

- Existing Super Admin recovery-token authentication, dashboard and sign-out passed against hosted Auth. The password form rejected an ordinary account. The exact production callback is allowlisted. A temporary hosted Auth account verified password login, explicit Super Admin role enforcement and logout. Its role and account were removed. Admin login was checked at 320, 360, 390, 430, 768 and 1440px. Existing-owner password and email delivery remain unverified. The owner account and password were preserved.
- Run the full V8 acceptance matrix, security checks and mobile viewport checks. Collect browser screenshots and actual downloaded graphics. Recheck that the ordinary production UI makes no recognition asset requests.
- The production alias was confirmed on the manual release. Workspace and admin password login returned 200, anonymous admin access redirected to login, and the recognition route returned 404. Hosted rollback suites passed for 72-team qualification, tournaments, scrims, platform admin and organiser templates.
