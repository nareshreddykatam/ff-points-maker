# V8 continuation checklist

Production application code remains on 1167401. The V8 branch builds locally. Chromium verified the local fixture at 390px with 12 teams and six matches, no date or time, tag search after refresh, a saved incomplete match, final nine played and three absent, zero kills and two End SS references retained after refresh. No recognition controls or mandatory reason field were visible in that fixture. The same persistence primitives passed hosted rollback tests independently. The existing Supabase project has additive migrations 20261205000100, 20261205000200 and 20261205000300. Keep the current production code live until the V8 acceptance checks pass.

## Manual workflow

- Re-run hosted rollback tests in supabase/tests/v8_manual_workflow.sql. They cover draft results, absence enforcement, ordinary completion without a user reason, and tag and absence isolation.
- Hosted Chromium verified 12 slots, nine played, three absent, draft and tag refresh, zero kills, two private images across independent Auth sessions, and no ordinary confirmation field or recognition requests. The synthetic event, account and three objects were removed. Verify duplicate tags and network retry across the remaining viewports.
- Switching, zoom, fullscreen, removal and replacement passed with hosted Storage, including persistence after refresh. The original binary is retained for audit when a reference is removed. A 1920 × 1080 standings poster downloaded and was visually checked. Thumbnail styling and full viewport coverage remain open.
- Include organiser, stage, schedule and game in home cards, tournament creation and applicable poster fields. Scrim scheduling is already optional and persists a local time labelled IST. Add remembered organiser details.
- Complete a clearly marked provisional standings view for incomplete matches. Preserve the approval and qualification gates. The V8 save RPC rejects completion with pending slots. Before retiring the legacy direct RPC paths, verify callers and enforce that invariant across every remaining completion path without breaking existing clients.

## Games and graphics

- Add a persisted game preset and a capacity strategy across scoring rules, placement validation, slots, tournament grouping, revisions, rankings, import and exports. Verify BGMI scoring conventions and label any preset configurable. Test Free Fire MAX and the 72-to-36-to-12 regression as well as 16-team BGMI events.
- Complete all 12 Graphics Studio categories in the V8 specification with scoped match or stage data, correct ranking by raw kills or placement points, native-resolution downloads, original layouts and template approval tests.
- Finish reusable team cards and introduction graphics, certificate selection and bulk export, portable import/export, source-preserving event merges, registration approval and audited score adjustments.

## Admin and release

- Existing Super Admin recovery-token authentication, dashboard and sign-out passed against hosted Auth. The password form rejected an ordinary account. The exact production callback is allowlisted. Verify existing-owner password sign-in and email delivery and completion before promotion.
- Run the full V8 acceptance matrix, security checks and mobile viewport checks. Collect browser screenshots and actual downloaded graphics. Recheck that the ordinary production UI makes no recognition asset requests.
- Commit and push the completed release, promote it on the existing Vercel project and verify production. No release of this partial branch is recorded.
