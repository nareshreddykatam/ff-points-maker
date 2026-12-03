# Phase 5 hosted migration plan — approval required

## Target and preflight evidence

- Project: `ff-points-maker-dev`, ref `djfdmekbrgzblaydxtlo`, region `ap-south-1`, status `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Hosted migration history ends at `20261127131758 isolate_shared_workspace` (22 migrations). The repository has two later candidate migrations, neither present in hosted history.
- Live `poster_templates` currently has only `id, slug, name, visibility, published, version`; no `owner_organisation_id`, `category`, `review_status`, or `created_by`.
- Four poster template rows exist (three published, one unpublished). The pending migration adds nullable ownership and uses a default `approved` status for the existing base templates; existing template rows are not rewritten except by that default.
- `restricted-template-assets` exists, is private, allows PNG/JPEG/WebP, has a 5 MiB limit, and currently contains zero objects. Existing Storage read/upload policies are scoped to template permission helpers.
- `platform_roles` contains zero rows and zero `super_admin` roles. An admin review test cannot be authorized yet.
- Critical security issues and health issues returned none. Security warnings include disabled leaked-password protection and 57 authenticated-executable `SECURITY DEFINER` function advisories. These functions need intent review; do not bulk-revoke them because application RPCs rely on protected functions.
- A database backup/PITR restore point was not verified through available tools.

## Exact migration sequence

1. `supabase/migrations/20261203000100_private_poster_template_capacity.sql` — SHA-256 `afb17d54e314db2f625c2dd4e292ecabd282ba44521c88336dd54917c7bdef7d`. Updates only the private template bucket limit from 5 MiB to 20 MiB, retains the current MIME allowlist, and adds an authenticated Super Admin read policy for template assets.
2. `supabase/migrations/20261203000200_organiser_poster_templates.sql` — SHA-256 `154706ed6e69b8590129bd984078ccebc999861faebc3c9c2ffa7ab72f20a81b`. Adds nullable organisation ownership, category, review status and creator columns; owner/category index; owner/admin RLS policies; ownership-checked create/submit functions; and a Super Admin-only review function that requires a reviewed non-empty v2 mapping before approval.

No hosted migration version conflict was found. The project already has the referenced organisations, profiles, platform-admin, audit, poster-template and Storage objects. Apply strictly in the order above to the development ref only, after confirming a current restorable backup and authorizing an isolated test admin. Do not target any production project.

## Data and security review

The template bucket remains private. The 20 MiB limit matches the server-side upload validation in `uploadOrganiserTemplate`. The status default preserves usability for the four existing non-organisation templates. New organiser templates start unpublished and `setting_up`, become `pending_review` on submission, and can become `approved`/published only through `review_organiser_template`, which calls `is_platform_admin`. Owner access is checked through organisation ownership or the existing `manage_events`/`download_tables` permissions. An unrelated organisation cannot satisfy this helper.

No table-wide grants or anonymous access are introduced. New security-definer RPCs are granted to authenticated users but check `auth.uid()` plus the exact organisation/admin permission server-side. The security advisor will continue to surface these functions for review; that warning is not a reason to weaken or bypass their checks.

## Backup, validation and rollback

Before approval, capture a restorable database backup/PITR point, the current bucket settings, current migration list, and these file hashes. After each migration, verify the migration-history row, new columns/index, RLS/policies/functions, unchanged four template records, and private bucket visibility. Test one isolated owner upload, cross-organisation denial, and admin review before enabling wider use.

Migration 1 can be reversed by dropping `template_asset_admin_read` and restoring the 5 MiB bucket limit. Migration 2 adds schema and security-definer functions. Before any organiser template is created, a reviewed rollback can remove its policies/functions/index/columns and restore the original `can_use_poster_template` definition. Once organisation-owned templates or review versions exist, do not drop their columns or data; prefer a forward fix. Keep uploaded objects private and retain audit rows. No rollback was executed.

## Pending approval

These migrations were inspected only. Neither was applied. Approval must name both migration files and target `djfdmekbrgzblaydxtlo`; it must not be inferred from the general Phase 5 request because this request explicitly requires owner approval.
