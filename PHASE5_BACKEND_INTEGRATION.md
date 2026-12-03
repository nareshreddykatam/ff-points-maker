# Phase 5 backend integration

## Existing integration

This branch already uses the existing Supabase SSR pattern. `requireSession()` obtains the authenticated user session, and server actions call Supabase RPCs and Storage using that user context. No service-role key is used by application code. Current integration paths include manual scrim result saves, roster operations, tournament actions, template upload/submission, administrator review, poster payload generation, and signed private image previews.

The local environment has no `.env.local` or `.env.development.local`. The provided `.env.example` documents `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; the backend runtime needs those values and a normal authenticated Supabase session. No credential file was created. No auth architecture or guest access was changed.

## Compatibility repair

The development database has not applied the two Phase 3 poster-template migrations, so `poster_templates.review_status` does not yet exist. The template page previously treated that missing column as a complete page failure. This phase adds a narrow compatibility path: if and only if the error identifies the missing `review_status` column, the server reloads the existing base columns, keeps the current gallery available, and withholds organization upload controls with a clear explanation. Permission errors and unrelated schema errors remain errors. The feature does not imitate persistent upload/review behavior.

Files: `src/app/workspace/templates/page.tsx`, `src/app/workspace/templates/gallery.tsx`, and `src/lib/posters/template-schema-compat.ts`.

## Verification boundary

The owner fixture at http://127.0.0.1:3011 is a local JSON fixture, not a Supabase session. It remains available and returned HTTP 200. Anonymous Data API reads were tested separately against the development project using its publishable key in memory; the key was not saved or printed. All 33 relations checked rejected anonymous reads.

Persistent authenticated workflows, uploads, cross-session retrieval, and Super Admin actions remain unverified because the local app has no auth session, the template migrations are pending, and the project has zero platform roles. No hosted writes were made.
