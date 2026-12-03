# Template backend requirements and prepared migrations

## Existing backend inspected

The repository already contains `poster_templates`, versioned JSONB `poster_template_versions`, restricted `poster_template_grants`, the `restricted-template-assets` private Storage bucket, server-side `poster_payload`, `save_platform_template`, version activation and platform audit events. The bucket previously limited an image to 5 MiB. The supplied organiser artwork includes PNGs larger than that limit.

## Prepared additive changes

Two local migrations were added; neither was applied to a hosted or local Supabase database:

- `20261203000100_private_poster_template_capacity.sql`: raises the private image limit to 20 MiB and grants only Super Admin read access for review.
- `20261203000200_organiser_poster_templates.sql`: adds organisation ownership, category, upload/review state and creator metadata; adds owner-only setup reads, scoped private Storage insert/read policies, organiser create/submit functions and a Super Admin review function. Approval remains restricted and requires a saved V2 mapping marked as reviewed. The function never changes organiser template visibility to public.

Migrations are additive; they do not reset or drop tables or data. The existing screenshot design still stores a single screenshot path on a result revision. A future multiple-reference proposal should use an additive child table such as `result_screenshot_references(revision_id, object_path, ordinal, uploaded_at, uploaded_by)` with a foreign key, per-event Storage policy, and RLS tied to revision ownership. That unrelated schema change was not added here.

## Data and generation flow

`poster_payload` continues to read the existing authorized standings/scoring query. V2 rendering consumes its raw kills and kill points as distinct fields. Slot payloads are explicitly typed as slot numbers in the slots route. Render output uses only the mapped source template and the authorized existing poster data. It does not change scoring, tie-breakers, strict approval, publication or revision state.

## Required application before use

The hosted Supabase migration state and project credentials were not available from this worktree, so migration execution and policy verification are pending. Do not use V2 organizer uploads until both migrations have been applied and the database tests have passed in a disposable local Supabase instance. Private template assets must remain in `restricted-template-assets`; the public asset bucket must not be used for originals.
