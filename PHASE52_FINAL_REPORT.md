# Phase 5.2 release verification

## Decision and approval request

The two revised migrations are ready for owner review. Both remain unapplied on ff-points-maker-dev (djfdmekbrgzblaydxtlo). Apply only in the following order after explicit approval of these SHA-256 hashes. They identify both the tested local files and the staged Git blobs.

| Migration                                       | SHA-256                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| 20261203000100_private_poster_template_capacity | ee9476e99cc08d27f3d64c3f496212693b5865dba21f82ecfd7d3ed18f9d5143 |
| 20261203000200_organiser_poster_templates       | 78e6f5b2f874bd844de3a8c335574a7ffb97035c96343d9700d9375f6a2b0392 |

The complete SQL diff is reproducible with `git diff d43bb4e HEAD -- supabase/migrations`. A standalone PHASE52_MIGRATIONS.patch is in the private phase52_acceptance evidence directory.

## Security and recovery

The targeted hosted preflight found 22 applied migrations through 20261127131758, four templates, four versions and zero objects in the private bucket. The Phase 5.1 template-state snapshot was rehashed (3dea8ea008ab61a6d0a7934b72107fc389adbbb65db01b762ba8159f37e64570). Exact hosted definitions and grants for the four replaced public functions were also saved privately. Full-project point-in-time recovery and a hosted restore have not been verified.

The capacity migration retains a private bucket. It increases the bucket limit to 20 MiB and scopes the added read policy to explicit administrators and eligible template IDs. The second migration retains legacy demo-template visibility and existing template versions. An owner or staff member with manage_events can submit a new source. Each submission appends a version, clears its mapping and removes the template from publication until approval. A reviewer must have an explicit non-demo Super Admin role. Approval requires the current source, a reviewed v2 mapping and a nonempty text array. The app performs detailed field validation. Legacy save, activate and grant operations reject organisation-owned targets. Review and submission write audit records. The SQL test checks rejection as well as approval.

Immediately before execution, recheck project, hashes, migration history, bucket and template state. Apply the first file in its own transaction and record its migration history. Confirm the bucket and grants, then apply the second file in its own transaction. Stop on drift or failed assertions. An uncommitted transaction can be rolled back. If the second step fails after the first commits, leave the second unapplied and restore the captured bucket settings and added access policy through an owner-reviewed recovery transaction if needed. After new submissions exist, retain all version and audit rows and use a reviewed forward correction. The Next server-action request body limit remains 11 MB, so the bucket limit alone does not enable 20 MiB browser uploads.

## Administrator and template workflow

The designated development Auth account had a confirmed email and non-demo identity. The authorised assignment used public.platform_roles. A second hosted query confirmed exactly one matching verified Super Admin role. The local sign-in form responded and an unauthenticated request to /admin redirected. Owner password sign-in and an authenticated dashboard session remain unverified. The owner can use http://127.0.0.1:3012/login/admin-setup and choose Sign in. No password or session token is required in chat.

Private uploads, mapping, approval, rejection, resubmission, independent-session persistence and PNG downloads for the six supplied templates are pending hosted migration approval and authorised browser sessions. The disposable SQL lifecycle exercised metadata and Storage policies with synthetic rows. It did not upload actual binaries through hosted Storage.

## Tournament creation and results

The wizard submitted a valid plan to create_tournament_plan. The JSON test fixture had no handler and returned a successful null result. The server action then constructed an invalid tournament location. The fixture now stores the synthetic plan, groups, rounds and rules and returns the persisted UUID. The server action requires a UUID before redirecting. The existing hosted creation RPC needed no change. Chromium created a 72-slot plan and reloaded all ten groups under its returned UUID.

In disposable PostgreSQL the application's functions registered and allocated 72 synthetic teams to six opening groups, accepted and approved ten manual group matches, advanced 36 teams to three semifinals and 12 to the final. The final standings query returned 12 rows. Nine advancement runs produced 120 total slot assignments across the rounds. A snapshot of the database-generated results was loaded into the local UI fixture to verify browser rendering. Chromium opened the final group, displayed an approved revision and 12 ranked teams, and downloaded the Excel export from Teams. Reopening the workbook yielded 121 rows including its header. The calculation and advancement writes were exercised through the database functions. A continuous authenticated browser run submitting all ten rounds of match data and confirming advancement through the UI is still pending.

## Regression results

- All 61 Node tests passed.
- All 17 existing database regression suites passed in disposable PostgreSQL using pgTAP 1.3.4. The test runtime supplied synthetic Auth/Storage tables and an adapter backed by random UUID bytes for the two invitation tests requiring pgcrypto random bytes.
- The additional rollback-only phase52_template_review.sql passed after replaying the complete local migration chain. It exercised two isolated organisations, demo and explicit administrator roles, private source access, direct mapping-write protection, review transitions, mapping checks and version preservation.
- TypeScript, ESLint and the local Next.js production build passed. Changed TypeScript files passed Prettier. The 146 pre-existing repository formatting findings reported in Phase 5.1 are outside this diff.
- Opening manual score entry in Chromium made zero requests for OCR assets, Tesseract, ONNX, trained data or WASM during the observed interaction.
- The local fixture is at http://127.0.0.1:3011. Private QA evidence includes grand-final.png and tournament-slots.xlsx. Hosted-template browser acceptance and deployment are distinct from this local build.
