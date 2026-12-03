# Template security report

## Code controls added

- Organiser upload is a server action and requires an organisation UUID, an allowed category, an image MIME type, and a file no larger than 20 MiB. The create/submit RPCs independently enforce organisation ownership or the existing manager permissions.
- Template originals are stored under the existing private bucket. Asset names are scoped by template UUID; the prepared migration adds owner-scoped storage policies. No public Storage URLs are created.
- Super Admin mapping and review actions check `is_platform_admin` server-side. Admin upload assets require a template UUID path. Approval requires the explicit mapping review decision plus a sample-rendered mapping fingerprint matching the submitted JSON.
- The review function preserves `restricted` visibility. Existing templates remain on their versioned path. No service-role key is used by browser code.
- Render inputs are validated server-side before saving the version mapping and again in the renderer. Unmapped/required score fields fail rather than being substituted.
- Existing audited result publication safeguards were not modified.

## Verification status

`supabase/tests/database/organiser-templates.test.sql` adds pgTAP checks for the owner lifecycle, setup state, unpublished defaults, cross-organisation read isolation and Super Admin-only approval. It has **not** been run because no local or hosted Supabase service is connected. The migrations have not been applied. No hosted RLS or private asset access result is claimed.

The upload interface, mapping editor and status behavior were not exercised through actual application routes because a local Next server could not be launched in this runtime. The production build worker also failed to start. Playwright verified the real V2 canvas renderer against private template pixels, but not the application authentication or Supabase policy layer.

## Residual risks to close before production

1. Apply both additive migrations to a disposable local Supabase database and run all SQL tests, including the new owner isolation suite.
2. Verify a non-owner cannot read a draft version or sign its Storage image and a Super Admin can review it.
3. Verify the actual upload, sample, approve, organiser selection and download route in desktop and mobile Playwright sessions.
4. Confirm ambiguous field semantics with the template owner before enabling a template for organizers.

No production deployment, data mutation, bucket policy change or real poster publish occurred during this phase.
