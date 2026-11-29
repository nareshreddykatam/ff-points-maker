# Development plan

## Environment inspection

The workspace was empty at initial inspection. The Codex command runner inherited no PATH or core Windows environment variables. Windows PowerShell reported `8009001d` and Node.js aborted during startup in that environment. Both ran when launched with process-only Windows and user directory variables and a scoped PATH. No system settings changed. The verified tools include Windows PowerShell 5.1, Node.js 24.18.1 LTS, npm 11.16.0, Git 2.55.0.windows.3 and PostgreSQL client 18.6. Git was initialised on `main`.

Supabase CLI 2.118.0 is installed. During initial verification the CLI could not find Docker or Podman. The migration ran successfully on an isolated PostgreSQL 18.6 instance with minimal Supabase auth and bucket fixtures. The checks verified profile backfill and signup provisioning, private bucket definitions, tenant-scoped reads, grant integrity and denial of anonymous access, direct writes and self-promotion. The disposable instance was stopped afterward.

The lint setup pins ESLint 9.39.5 because the current Next.js config includes plugins whose peer ranges end at ESLint 9. Revisit the pin when those plugins support a maintained major.

The clean npm install, lint, formatting check, TypeScript check, two unit tests and production build passed. The production server returned HTTP 200 with the expected heading and stylesheet on loopback.

Phase 1 verification completed on 2026-11-26 using `ff-points-maker-dev` (`djfdmekbrgzblaydxtlo`, Mumbai). The authenticated CLI confirmed the project was healthy and linked the checkout. The dry run listed only the foundation migration. Remote migration history recorded `20261126000100` after the push. The hosted Data API passed five anonymous-denial checks, and the linked CLI Management API query passed all 13 pgTAP assertions. A separate query confirmed zero persisted auth, organisation or Storage fixtures. Local Supabase boot, reset and container-specific checks are outside this workflow. Cloud resets and deletions require explicit approval. See the [Cloud runbook](README.md).

## Phase gates

| Phase                           | Scope                                                                                                                                                                                                   | Exit criteria                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Foundation and database      | Verify toolchain, scaffold Next.js and Tailwind, configure environments, set up migrations and test harnesses. Implement the approved tenant-aware foundation and add feature tables with their phases. | The build passes. The development project records the foundation migration and passes baseline RLS, constraint and Data API checks.                   |
| 2. Authentication and dashboard | Google sign-in and callback, profile, session handling and responsive dashboard with the five requested areas.                                                                                          | Sign-in, sign-out, expired sessions and protected routes verified.                                                                                    |
| 3. Daily Scrims and scoring     | Scrim setup, roster and match navigation, screenshot upload with zoom and fullscreen, result entry and match/overall standings.                                                                         | Match-count and roster limits enforced, duplicate positions rejected, scoring and five-level ranking tested.                                          |
| 4. Organisations and staff      | Ownership, invitations, granular permissions and scoped event access.                                                                                                                                   | Each permission tested independently, including revocation and cross-org database and Storage denial.                                                 |
| 5. Roadmap and slots            | Visual roadmap, round and group setup, Excel preview/import, allocation, reshuffle, swap, edits and slot-list downloads. Add approved paid/direct entry and replacement behavior.                       | Import errors are actionable and concurrent allocation changes preserve capacity and history.                                                         |
| 6. Qualification                | Route qualifying teams, mark eliminations and handle authorised overrides and approved correction workflows.                                                                                            | Advancement agrees with standings, honours cutoff rules and remains consistent on retries or concurrent writes.                                       |
| 7. Posters and templates        | Branding, versioned templates, match and overall PNG export, public and restricted access.                                                                                                              | Required columns present, fonts and assets load, resolution and mobile rendering verified, revoked users cannot fetch new restricted export payloads. |
| 8. Super Admin                  | User and organisation management, platform access and template availability and grants.                                                                                                                 | Privileged actions deny non-admin callers and audit records identify actor, action and target.                                                        |
| 9. Testing and deployment       | Finish browser, database and deployment checks. Verify OAuth, quotas, operational monitoring and recovery.                                                                                              | Clean production build, staging smoke test, verified restore procedure and agreed launch criteria.                                                    |

Automated checks begin in phase 1. Add fixtures for each tie-break level, differing kill multipliers, duplicate positions, 12/13 team boundaries, qualification cutoffs, retries, capacity conflicts and correction paths. Verify unauthorised actions across UI, server endpoints, database and Storage. Run browser checks on desktop and mobile for screenshot entry, roadmap editing and PNG export.

## Approval and maintenance

Phase 1 is approved. Phases 2–9 are authorised to proceed continuously. See [README.md](README.md) for verification commands. Keep significant business decisions explicit and preserve the linked development database.

## Implementation checklist

### V3 checklist

- [x] Add permanent team and player registration, membership history, snapshots, and CSV/XLSX import.
- [x] Add browser OCR, match review, deduplication and revision audit.
- [x] Verify the mobile recognition workflow on a synthetic image, including a duplicate upload and reviewed publication.
- [ ] Complete verification on organiser-provided Free Fire and Free Fire MAX screenshots and measure IGN, kill and placement accuracy.
- [ ] Complete native PNG file-save acceptance on Android and iOS.

### V2 checklist

- [x] Audit workspace routes and capture template runtime evidence. The reported React error was not reproduced.
- [x] Rebuild responsive navigation and separate platform administration.
- [x] Replace result entry with team search, screenshot preview and six-player lineups.
- [x] Add player persistence, leaderboard and Cloud policy checks.
- [x] Improve event creation, tournament workspace, gallery and poster export.
- [x] Exercise the mobile score entry and tournament workflow in Chromium and check 360, 390, 430, 768 and 1440 px layouts.
- [ ] Confirm native PNG saves in a regular browser and the native share sheet on a mobile device.

- [x] Phase 1 foundation and Cloud verification.
- [x] Phase 2 application implementation. The login page, unauthenticated workspace redirect, invalid callback redirect, production build and four Cloud profile policy assertions passed. Full Google sign-in and session refresh remain pending provider configuration.
- [x] Phase 3 scrim setup, roster and logo actions, screenshot editor, result revisions and standings. Migration `20261126000300`, production build and 12 Cloud pgTAP assertions passed. Signed-in file and result entry browser checks remain pending Google configuration. Poster exports are tracked in Phase 7.
- [x] Phase 4 organisation settings, private branding, staff directory, invitations, permission changes and scoped scrim creation. Migration `20261126000400`, build and nine Cloud pgTAP assertions passed.
- [x] Phase 5 roadmap, publication, XLSX preview and mapping, registration, allocation, swaps, replacements, manual payments and CSV. Migration `20261126000500`, build and eight Cloud assertions passed. The browser parser accepts the first XLSX sheet and imports complete valid batches.
- [x] Phase 6 approved-only tournament scoring, preview, qualification and correction controls. Migration `20261126000600`, build and ten Cloud assertions passed. The 72-team fixture advanced exactly 36 distinct teams, with six recorded runs.
- [x] Phase 7 poster templates, private branding, server-validated export payloads, three orientations and paginated PNG generation. Migration `20261126000700`, production build and five Cloud poster permission assertions passed. Signed-in Canvas checks remain in the release checklist.
- [x] Phase 8 protected platform directory, template creation and publishing, version activation, per-user access and platform audit. Migration `20261126000800`, build and eight Cloud assertions passed. No real account has been provisioned as Super Admin.
- [x] Phase 9 dashboard metrics, event history, roadmap progress and local release build. Migration `20261126000900` shipped. Desktop and mobile browser checks passed, including a signed-in scrim workflow using a disposable Supabase account.
- [ ] Configure the Google provider and verify an interactive Google sign-in and OAuth session refresh.
- [ ] Confirm browser-managed PNG file save in a regular Windows browser. The headless runner cancels ordinary control downloads too. Canvas PNG output was verified directly.
- [ ] Confirm the first Super Admin account and follow the bootstrap procedure in [SECURITY.md](SECURITY.md).
- [x] Local demo access uses isolated owner, staff and scoped admin identities with no interactive sign-in. Production runtime lockout verified. Migration `20261126001000` isolates demo administration.

## V4 recognition upgrade

Scrim creation accepts pasted numbered or unnumbered team lists and previews editable slots before submission. Lobby recognition and multi-image match review remain pending. See [the real screenshot baseline](V4_RECOGNITION_REPORT.md).

### V4 continuation checklist

- [x] Editable paste preview for scrim creation and tournament registration.
- [x] Browser crop OCR preview, overlap comparison, and measured partial benchmark on all 15 real images.
- [ ] Persist tournament registration numbers independently of group assignments. Extend the existing registration RPC transactionally and retain group reshuffling and manual edits.
- [ ] Replace fixed lobby crop offsets with detected card boundaries and recognize low-contrast single and double digits. Validate slot labels before writes and add per-field source crops. Reuse tenant-scoped roster registration and link the group snapshot in a transactional RPC.
- [ ] Detect scroll boundaries and rank labels before reading result fields. Verify graphical badge anchors and manually annotate readable rows in all 15 captures. Keep the images outside Git.
- [ ] Resolve pair suggestions into explicit, user-confirmed match batches. Persist all evidence and source references in the existing recognition history before routing validated roster matches to the existing audited approval action.
- [ ] Verify corrections, substitutes, scoring, standings, signed private evidence, mobile and desktop publishing, and PNG downloads. Repeat the benchmark on independent images before claiming generalization.

### Competitive verification continuation

- [x] Require an explicit review note and matching screenshot evidence in the recognition RPC. Verify denial with direct hosted pgTAP and the local browser.
- [x] Add a second elimination digit pass and benchmark the supplied images again.
- [ ] Add versioned field-level evidence for layout OCR and enforce critical-field resolution across every publishing entry point, including manual revisions and tournament approval.
- [ ] Implement persistent lobby-to-lineup and scoreboard-to-draft integration, and optional second-person approval. Preserve existing revisions and team permissions.
- [ ] Resolve the per-capture failures in the recognition report and complete the remaining acceptance metrics before competitive release.

### Core workflow continuation

- [x] Detect 12 lobby slot labels from the supplied three-capture batch and persist confirmed slot rosters via a transactional, tenant-scoped RPC.
- [x] Feed stored scoreboard crops into the audited result editor and verify a real four-player draft after refresh.
- [x] Confirm a suggested pair for the currently selected match and reload both private source screenshots.
- [ ] Finish full player annotation and resolve roster identity conflicts, particularly when complementary images produce different name crops for the same player.
- [ ] Verify right-panel rank and partial row extraction for every readable placement. Improve the 4/8 pair miss and 5/12 false suggestion using cross-capture structural evidence.
- [ ] Extend field-level review and second-person approval to all publishing paths. Complete all six matches, independent results comparison and poster verification in the isolated acceptance scrim.

### Competitive acceptance continuation

- [x] Benchmark all lobby name positions with alternate individual crops. Keep disagreements in review and confirm two additional rosters.
- [x] Evaluate all 66 combinations of real result captures. Suggest the six known pairs with no false suggestions in this dataset.
- [ ] Verify and persist the remaining eight rosters. Resolve decorative IGN differences and occluded names before linking an immutable snapshot.
- [ ] Annotate placements, player identities and eliminations across all right panels. Assign the confirmed pairs to match numbers and verify all 72 team result rows before submitting.
- [ ] Complete cross-path field evidence and optional second-person approval, then compare published standings, leaderboard, Top Fraggers and poster PNGs with independent ground truth.

### Player diagnostics and guarded submission

- [x] Export all real lobby name crops and both preprocessing traces with per-character confidence.
- [x] Save organiser-confirmed slots 3 and 11 and verify the linked rosters after refresh.
- [x] Recheck score-crop pairing and benchmark the 72 visible right-panel rank labels.
- [x] Add a common result-revision gate for matches with recognition evidence and verify the direct-RPC denial in development.
- [ ] Review the remaining six team rosters, rank 11 across images 2–12, rank 8 in image 8, and all unverified player and kill fields before finalising six match drafts.
- [ ] Complete optional second-person approval and field-level auditing, confirm match-number assignments, and verify published standings, leaderboards and posters against independently checked results.

### Consolidated review and functional acceptance

- [x] Show crops and candidate spellings together in the lobby review. Paste a complete lineup and save checked rosters from the same screen.
- [x] Preserve unresolved edits as review drafts and verify blank eliminations survive refresh before human confirmation and submission.
- [x] Exercise the manifest-driven benchmark on the existing 15 captures. Retain the 12 detected slots and the six correct pair suggestions.
- [ ] Confirm the remaining rosters in slots 4, 5, 6, 9, 10 and 12. Resolve and enter visible missing rank and player fields. The screenshots establish pairs but do not establish chronological match numbers.
- [ ] Finish competitive second-person approval and field-level verification beyond recognition-backed submissions. Independently verify and publish six complete matches in the acceptance scrim.

### Strict approval and consolidated scrim review

- [x] Add optional second-person approval for organisation scrims and tournaments. Store the selected mode with the submitted revision.
- [x] Require verified evidence for strict submissions, reject direct unaudited strict submissions, and hide pending strict scrim results from standings and progress.
- [x] Put roster gaps and all scheduled match statuses in a single scrim overview. Let the organiser assign each proposed pair directly to a scheduled match.
- [x] Add folder-based benchmark inputs and per-field summary counts. Keep OCR preprocessing unchanged.
- [ ] Extend field-level verification to legacy non-strict manual submissions and complete a cross-match view of individual unresolved player and kill fields.
- [ ] Collect the remaining six roster confirmations, confirm all pair-to-match assignments, and independently verify the six real results and their poster outputs.

### Universal auditing and implementation closure

- [x] Require evidence attestation on all new submitted revisions and preserve the screenshot-free manual-only path.
- [x] Edit and bulk-save review drafts across matches, with private crop references and explicit unresolved fields.
- [x] Import verified shadow datasets from local folders and report discrepancies, coverage, corrections and processing time.
- [x] Verify synthetic match and overall standings, player leaders, Top Fraggers, tournament qualification, revisions and authenticated PNG delivery.
- [ ] Independently verify the six real acceptance matches using the existing organiser review queue. Native browser file saving and real competitive outputs still require acceptance verification.

## V4.1 organiser interface rollout

Capture the existing deployment at desktop and mobile sizes before changing the workspace. Verify redesigned navigation and layout at 320, 360, 390, 430, tablet and desktop widths. Exercise setup, saving and reopening a match, scoring and independent review boundaries, tournament advancement, and the PNG attachment path using isolated fixtures. Keep benchmark evidence and credentials out of the repository.

### V4.1 verification on 27 November 2026

- The 320 px setup test restored a partial draft after reload, pasted twelve teams, created six scheduled matches and verified one confirmed fixture roster after refresh.
- The mobile results regression checked screenshot persistence, zoom, manual scoring, substitution, standings and PNG attachment delivery. Tournament testing covered Excel import and export, published groups, approved results and qualification. The OCR regression tested audited result publication with a synthetic score image.
- Three original lobby captures produced 23 name suggestions in the setup wizard. Suggestions remained unconfirmed and no real player names from that check were saved.
- The measured desktop dashboard had 11 visible main-content links and buttons before the change and 8 after it. Primary navigation changed from eight desktop links and five mobile items to four on both. Scrim setup retained five steps. The flow adds an explicit match selection before editing.
- The production build, lint, 26 unit tests, 33 hosted API checks and 16 transactional database suites passed. Native PNG file saving and a complete published six-match real scrim were not verified.

## V7 beta release

Approved on 2026-11-28. The release branch adds client-side recognition and an optional handoff to existing audited review. Validate local production build and real browser inference, then verify a Vercel preview before changing the existing production alias. The previous production deployment is the rollback point. Independent competitive validation remains open.
