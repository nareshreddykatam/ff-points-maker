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

## Public demo

Production visits to the root open the browser-only demo. Team and score edits stay in local storage. Screenshots are read by the browser OCR worker and never uploaded. Personal and organisation workspaces, storage and platform administration still use the authenticated routes. The public demo supports a single match and cannot publish official results.
