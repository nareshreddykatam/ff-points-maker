# Vercel private beta

The release preparation builds from `fc64434`. Deploy the hardened descendant with access control enabled. The GitHub repository is public. Production workspace and admin access require an authenticated Supabase user whose UUID is in the server-side beta allowlist. Admin RPCs still enforce the existing platform role. Local demo authentication is development-only.

## Configuration

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` point to the existing development project.
- `APP_ORIGIN` is the exact HTTPS production origin. It must be set before rollout.
- `FF_BETA_USER_IDS` is a comma-separated list of pre-provisioned tester UUIDs. An empty value denies workspace access.
- Leave demo credentials and Supabase service-role credentials unset on Vercel.

Use dedicated beta accounts and isolated test events. Confirm the tester accounts have no access to official event workspaces. Enable the Google provider in Supabase with credentials held in the provider settings, register the Supabase Auth callback URI with Google, and add the exact deployed `/auth/callback` to Supabase's allowed redirects. Disable public sign-ups and pre-provision testers before granting app access.

## Rollback

Promote a previously verified, access-controlled deployment from the Vercel deployment history when one exists. For an initial deployment with no safe predecessor, remove beta access by clearing the server-side allowlist and redeploying, or disable the deployment. Leave the linked Supabase data and migrations intact. The source baseline predates the beta controls.

## Login-free development workspace

The original application opens at /workspace. Enable FF_SHARED_WORKSPACE only after applying the shared-workspace isolation migration and verifying a fresh restricted identity on the linked development project. Keep the existing authentication configuration for private routes. Configure FF_SHARED_SUPABASE_URL, FF_SHARED_SUPABASE_PUBLISHABLE_KEY, FF_SHARED_WORKSPACE_USER_ID, FF_SHARED_WORKSPACE_EMAIL, and FF_SHARED_WORKSPACE_PASSWORD as server-only variables. Provision a non-admin Auth user with app metadata ff_shared_workspace set to true. The shared workspace does not expose registration. Verify workspace, cross-project denial, and private storage before assigning production.

The development workspace shares edits across visitors. Independent approval still needs two authorised people, and cannot be attributed to a single shared account. Keep the official workspace protected.

## V4.1 interface rollout

The release uses the existing Vercel project and shared Supabase workspace configuration. V4.1 requires no environment variable or database migration. The previous application deployment is available at commit `aa90401` for rollback through Vercel.
