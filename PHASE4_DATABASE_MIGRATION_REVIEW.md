# Phase 4 database migration review

## Current verified state

Read-only inspection of the existing development Supabase project in ap-south-1 found migrations applied through `20261127131758 isolate_shared_workspace`. Candidate poster-template migrations `20261203000100_private_poster_template_capacity` and `20261203000200_organiser_poster_templates` are not applied. Existing data is present; no migration was applied and no rows were changed. Related public tables inspected have RLS enabled.

## Screenshot persistence gap

Existing result revisions store one screenshot path per revision; match_screenshot_latest stores one latest path per match. Recognition objects can contain multiple screenshots but are not revision-scoped. Multiple evidence screenshots therefore cannot be guaranteed to remain attached to the exact audited revision.

## Additive proposal (not applied)

Add a relation named result_revision_screenshots keyed by event/group/match/revision plus ordinal, with a unique object path and optional SHA-256 digest, uploader, and timestamp. Enforce a maximum of six in a transaction-safe write function or trigger. Validate that the parent revision and storage object belong to the same event/organization. Retain existing single-path columns for compatibility. RLS must reuse event membership/organization authorization rules; keep the bucket private. Revision save and screenshot association must be atomic. Retention must preserve evidence for audited revisions.

## Proposed checks (not executed)

1. Authorized owner attaches 1–6 images and can read them after refresh.
2. A seventh image and duplicate ordinal/path are rejected.
3. Cross-event and cross-organization references are rejected.
4. Anonymous and unrelated organizers cannot read or attach.
5. Failed revision save leaves no orphan associations; new revisions preserve older evidence.
6. Existing single-screenshot revisions remain readable.

No disposable local PostgreSQL/Supabase instance was available for execution. Hosted data was not used as a destructive test target.
