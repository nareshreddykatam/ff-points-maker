# Phase 5 persistence QA

## Verified

- Phase 4’s six synthetic manual scrim results persist across refresh in the private local JSON fixture. This is local-fixture persistence only, not Supabase persistence.
- Read-only queries confirmed the development project is healthy, has four poster template rows, an empty private template bucket, and migration history through `20261127131758`.
- An anonymous client using the project’s publishable key attempted reads from 33 application relations. All 33 returned the expected 401/403 with PostgreSQL `42501` and no data.
- Existing `result_revisions` stores one `screenshot_path` per revision. `match_screenshot_latest` stores one current path per match. `screenshot_recognition` allows multiple match images but is not a revision-scoped attachment list.

## Multiple screenshot references proposal

Add an additive `result_revision_screenshot_refs` relation keyed by `(group_id, match_number, version, ordinal)` with ordinal 1–6, event ID, private `match-screenshots` object path, SHA-256, uploader and timestamp. Add a composite foreign key to the existing unique revision key `(event_id, group_id, match_number, version)`. Preserve `result_revisions.screenshot_path` for backward compatibility and existing verification receipts.

Do not permit direct client updates/deletes. A server-side, authenticated transaction must attach all image references as part of creating the result revision, validate the user’s `enter_points`/`edit_results` capability, ensure each object is under that event/group/match path and exists in the private bucket, enforce at most six unique objects, and keep associations immutable after submission. Existing references must remain readable after newer revisions. Event readers can select attachment metadata through `can_read_event(event_id)`; anonymous users and other tenants receive no rows. The upload UI must support source switching, zoom, full-screen review, refresh, and authorized retrieval.

## Security test plan (not executed)

1. Owner and authorized event editor can attach one to six distinct references atomically.
2. Seven images, duplicate ordinal/path/digest, nonexistent Storage objects, wrong event paths, and unrelated event IDs are rejected.
3. Anonymous and unrelated-tenant read/insert/update/delete are denied.
4. Read-only event members can retrieve metadata and private objects only through the existing authorized signed-URL flow.
5. A failed revision write leaves no reference rows; a committed revision keeps all references after refresh and after a later revision.
6. Existing single-screenshot revisions and `manual_result_verification.evidence_path` remain readable and unchanged.

This schema and its security tests require owner approval before becoming an active migration. No screenshot-reference migration was applied or added to the active migration directory.
