# Proposed PostgreSQL schema

The user approved the proposed model on 2026-11-26. The relationship map includes later phases.

## Phase 2 profile migration

`20261126000200` allows users to update their own optional display name via column grants and row-level security. The original signup trigger still provisions the profile row.

## Phase 3 scrims migration

`20261126000300` adds event ownership, groups, rules, teams, roster assignments and immutable result revisions. Match numbers are validated against the configured group count and materialised only when a result is saved. The ranking RPC aggregates submitted revisions under RLS. Screenshots and team logos use private event-scoped buckets.

## Phase 4 organisation migration

`20261126000400` adds invitation hashes, expiry and redemption state, activity auditing, private organisation logos, and organisation-scoped scrim creation. An owner provisions membership atomically. Invitations are one-time codes bound to a confirmed Google account email. Staff start without grants. Owner transfer remains open.

## Phase 5 tournament migration

`20261126000500` adds ordered rounds, per-group configuration, capacity reservations and explicit next-round routes. Registered teams count toward the initial slot limit. Direct entries use remaining destination capacity and support manual payment status. Slot changes record prior assignments in audit data.

## Phase 6 qualification migration

`20261126000600` adds approval metadata, transactional qualification snapshots and correction resolutions. Qualification locks the tournament and affected groups, requires all latest submitted matches approved and returns the original snapshot on retry.

## Phase 7 poster migration

`20261126000700` adds immutable template versions, per-account grants and an export RPC that checks both template and tenant access. Public templates are currently available to signed-in users. Assets are private and short-lived signed URLs are generated only after access checks.

## Phase 8 platform administration migration

`20261126000800` adds role-gated platform directory, template publication and version management, user grants and platform audit records. Platform directory responses contain account and organisation metadata. Access to private event content still goes through tenant policies.

## Phase 9 workspace migration

`20261126000900` adds RLS-scoped progress and workspace overview queries. An active event has remaining matches. Draft tournaments do not count as active. Completed matches are submitted scrim results or latest approved tournament submissions.

## Local demo migration

`20261126001000` scopes demo administration and template access, restricts invitations to the same demo or normal realm, and guards template asset writes by template ownership scope. The three test identities use trusted Auth app metadata. Normal platform roles keep the original separation from organisation roles.

## V2 scoring and roadmap migrations

`20261126001100` adds event-scoped players, team memberships, player slots and kills on immutable match lineups, and independent screenshot attachments. All are protected by the existing event read policy. The write RPC derives team kills from the lineup in the same transaction as the legacy score revision. Historical team-only rows remain valid and do not appear on player leaderboards. Player ranking uses total raw kills, then kills per match, case-folded name and player ID.

`20261126001200` adds an atomic tournament wizard RPC that reuses the existing tournament creation and round permission checks. Organisers configure advancement routes in the workspace before publishing.

## Phase 1 migration

Version `20261126000100` was applied to the dedicated Cloud development project on 2026-11-26. All 13 pgTAP assertions passed, all five anonymous Data API checks passed, and a follow-up query found zero persisted auth, organisation and Storage fixtures.

The foundation migration adds auth-linked UUID profiles with signup provisioning and backfill, separate Super Admin assignments, organisations, membership and the six required permission identifiers. A composite foreign key ties permission grants to membership in the same organisation. Organisation ownership and staff membership grant scoped organisation visibility. Users can read their own profile, membership and grant rows. Anonymous access, direct application writes and direct platform-role access are denied. Two private Storage buckets reserve namespaces for screenshots and restricted template assets. Client object access requires policies added by the dependent phases.

Organisation creation, paired owner membership, owner transfer, invitations and admin bootstrap remain unimplemented. Event, scoring, qualification and template tables will arrive with their workflows. Manual direct entries require no payments relation in the initial version.

| Relation                                                       | Parents and purpose                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| profiles, platform_roles                                       | Supabase auth.users anchors profiles and separately managed platform roles. Platform assignments are unique per user and role.                                                                                                                                                                 |
| organisations, organisation_members, member_permissions        | Organisations reference their owner. Membership connects organisations to users with one row per pair. Permission grants reference membership and are unique per membership and permission. Provision the owner and membership together.                                                       |
| organisation_invitations                                       | Organisation and inviter references, intended recipient, permission grants, token digest, validity and redemption metadata. Acceptance checks authenticated identity and creates membership transactionally.                                                                                   |
| events, scoring_rules, placement_rules                         | An event has exactly one owner scope, a user or organisation, and a scrim or tournament type. It records configured registered capacity where applicable. Versioned scoring rules belong to an event and hold the kill multiplier. Placement points are unique by rules revision and position. |
| rounds, groups, advancement_routes                             | Ordered rounds belong to an event. Groups belong to rounds and store qualification counts. Routes connect source groups to later destination groups in the same event. Route mapping and capacity rules depend on B6.                                                                          |
| event_teams, group_slots, slot_assignments                     | Teams belong to events. Groups own up to 12 numbered slots. Assignments link slots to event teams with provenance such as qualification, direct entry or replacement and a history of changes. Paid slots use the manual direct-entry workflow initially.                                      |
| matches, match_roster                                          | Matches belong to groups and are numbered within each group. A roster snapshots eligible team assignments for the match with up to 12 numbered entries.                                                                                                                                        |
| match_screenshots                                              | Match, object key, uploader, file metadata and upload state. Final cardinality depends on B11.                                                                                                                                                                                                 |
| result_revisions, match_results                                | A revision belongs to a match and its event's scoring rules and records author and approval metadata. Result rows reference roster entries and store position, raw kills and calculated values. One row per roster entry and unique occupied positions per revision.                           |
| qualification_runs, qualification_outcomes                     | A run references source group, eligible result revisions and route configuration. Outcomes record ranked team, qualification or elimination and any destination slot assignment. Retain source revision references for reproducibility.                                                        |
| templates, template_versions, template_assets, template_grants | Templates record availability. Versions hold rendering config and reference stored backgrounds, fonts, and logos. Grants map individual users to restricted templates and rights, subject to B9.                                                                                               |
| audit_events                                                   | Record actor, scope, action, affected record and timestamp for sensitive permission, results, qualification and admin changes. Restrict write access to trusted database operations and reads to separately authorised actors.                                                                 |

## Integrity and concurrency

V3 migrations `20261126001300` and `20261126001400` add organisation- or owner-scoped roster directories, stable player IDs, dated team memberships, and immutable event snapshots. The per-event player and normalized IGN constraints prevent duplicate registrations. Recognition jobs are unique by match and SHA-256. Scored reviews reference the screenshot, reviewer, corrected values and match revision. Uploads use the existing private bucket.

`20261127020127` retains OCR attempts and freezes the extraction used for each approval so that a retry cannot alter prior evidence.

Use foreign keys and same-parent composite keys to prevent cross-event and cross-org references, including roster/result links, scoring rules and advancement routes. Use bounded ordinal keys for 12-slot and 12-roster limits, positive configured match counts, valid position checks and nonnegative integer kills. Use a uniqueness constraint for one current assignment per slot and prevent a team occupying multiple active slots in the same group. Use transactional validation and locking for capacity across multiple rows, swaps, approval transitions and qualification. Index ownership, membership, group, match, revision and asset lookups used by policies and standings. Resolve historical deletion and retention semantics before defining destructive foreign-key actions.

## Policy matrix

| Resource                        | Read and write checks                                                                                                                                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profiles and platform access    | Users read their own profile and update permitted fields. Role management requires platform authority through a scoped operation. Never derive roles from client-editable metadata.                                                                       |
| Organisations and staff         | Reads require permitted membership or an explicitly authorised admin operation. Only authorised owners manage invitations and staff grants. Invitation acceptance verifies the recipient and consumes the invitation atomically.                          |
| Events and descendants          | Personal records require ownership. Organisation access requires active membership and the relevant permission for the operation. Enforce tenant checks on both old and new rows and prevent changing tenant ownership through general updates.           |
| Slot lists, results and exports | Enforce create tournament, manage slots, enter points, edit results, approve results, and download tables independently. Confirm related read rights under B8. Gate sensitive transitions and export assembly through permission-checked operations.      |
| Templates                       | Enforce availability and user grants for listing, asset access and export. Apply anonymous access only after B9 is resolved. Platform grants and revocations use privileged, audited operations.                                                          |
| Storage                         | Private screenshot and restricted asset buckets. Check object scope and operation against membership, ownership or template grants. Issue short-lived download URLs after permission checks. Use opaque scoped keys and server-validated upload metadata. |

Enable default-deny RLS on exposed tables. Apply explicit grants and policies to every operation and keep ranking queries subject to caller visibility. Restrict execution of transaction functions to intended callers. Where elevated database functions are required, fix the search path, qualify names and explicitly validate actor and scope. Service credentials bypass RLS and belong only in isolated maintenance or administration paths. Test revoked memberships and template grants, spoofed IDs, cross-tenant joins, direct API and RPC calls, and Storage access independently of the UI.

### Recognition verification notes

Migration `20261127023817_recognition_manual_verification.sql` adds nullable verification method and note fields to recognition reviews. Existing reviews retain their original audit record. New recognition approvals must reference a ready screenshot from the same match and include a review note. Publishing via the recognition RPC requires one review per submitted result. The transaction still delegates lineup validation and scoring to the existing authoritative write path.

### Confirmed lobby roster registration

Migration `20261127024836_confirmed_lobby_registration.sql` adds an authenticated RPC that checks slot management and registry permissions, locks the target group, verifies the expected event team, creates the reusable roster and links an immutable event snapshot. Existing linked or scored teams are rejected. Existing reusable rosters can be linked through the established roster workflow.

### Recognition evidence submission constraint

Migration `20261127042029_require_recognition_review_on_submit.sql` adds a deferred constraint trigger on submitted result revisions. When the match has recognition evidence, each saved result needs a manual review from a ready extraction in that transaction. A recognition-source insert locks the same group row used by result writes. Earlier revisions are preserved.

### Partial recognition review drafts

Migration `20261127043356_recognition_review_draft.sql` adds a permission-checked RPC for saving incomplete editor work under the existing screenshot extraction. Each save creates another recognition-history attempt with the acting reviewer. The draft does not create a result revision or change standings. Existing submission checks still require a complete audited review.

### Strict competitive revisions

Migration `20261127044651_competitive_revision_approval.sql` snapshots strict approval on each revision. Strict submissions require rows for every active group team and either an audited recognition review or a manual verification receipt. The manual receipt records the original storage path, reviewed input, reason and reviewer. The manual and recognition RPCs delegate scoring to the existing player match save function.

A strict revision cannot be approved by its submitter. Scrim standings, player leaderboards and completion counts exclude pending strict revisions. Tournament approval retains its existing qualification safeguards and also observes the strict self-approval prohibition. Pending strict submissions prevent disabling the mode. Viewing manual receipts uses event RLS.

### Universal result attestation

Migration `20261127114559_universal_result_attestation.sql` adds a deferred verification check for all new submitted revisions. It accepts a revision-scoped manual receipt from the submitting actor or a verified recognition record for every result row. The manual receipt has an optional screenshot path for standard manual-only results. Strict manual results still require match-scoped screenshot evidence and individual eliminations. Score calculation and strict approval use the existing RPCs. Historical revisions and their existing audit records are preserved.

## V4.1 interface compatibility

The V4.1 interface uses the existing event, group, slot, roster, result, and poster structures. Guided scrim creation resolves each submitted roster to the newly created group's assigned slot and uses the existing roster confirmation RPC. Unconfirmed candidates do not create roster records. V4.1 requires no new migration.

## V7 recognition metadata

No migration is required. Local recognition never calls Supabase. Explicit shared review stores boxed evidence and an optional recognition model string in the existing screenshot recognition extraction JSON. Private screenshot storage, existing RLS, revision auditing and publication RPCs continue to govern shared results.
