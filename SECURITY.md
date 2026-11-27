# Operational access

## Screenshot evidence

Roster identities, UIDs, OCR attempts and reviewer corrections are scoped to the actor's workspace or event. Screenshot bytes stay in private Storage. The browser downloads the OCR engine assets from the app. Recognition does not send screenshots to a third-party OCR API.

Supabase flags authenticated-callable security-definer RPCs. V3 follows the existing scoped RPC boundary for mutations that span tables. The database checks the actor and scope before mutating data. Anonymous access and cross-workspace denial are verified separately. [Supabase advisor guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)

## Local demo boundary

The local launcher requires explicit opt-in, Next.js development mode and the numeric loopback host. Requests use genuine Supabase sessions belonging to three synthetic identities. Demo passwords remain server-side. The role switch accepts same-origin POST requests and sets an HttpOnly role preference. Production rejects demo sessions and disables the switch.

The normal workspace role switch accepts owner and staff only. The separate admin demo route uses its own path-scoped session and requires the existing platform role check on every protected page and mutation. The PNG attachment endpoint requires a same-origin request and revalidates both export and template permissions.

Demo admin powers are limited in PostgreSQL to demo users, organisations, audit records and templates. Demo users cannot join normal organisations through invitations, and normal users cannot redeem demo invitations or access demo templates. The account is separate from the platform Super Admin provisioning below.

## Initial Super Admin

Confirm the project ref is `djfdmekbrgzblaydxtlo`. Ask the explicitly approved administrator to sign in with Google first. In the Supabase Dashboard, verify the signed-in account's email and UUID. In the SQL Editor for this development project, substitute that exact UUID and email in the following reviewed statement.

```sql
insert into public.platform_roles (user_id, role)
select id, 'super_admin'
from auth.users
where id = '<approved-user-uuid>'::uuid
  and lower(email) = lower('<approved-email>')
  and email_confirmed_at is not null
on conflict (user_id, role) do nothing
returning user_id, role;
```

Verify the returned account and open `/workspace/admin` while signed in. If no row was inserted, check the matching account and whether the role already exists. Organisation ownership confers no platform role. The application exposes no endpoint for granting or revoking platform roles. Template grants are a separate permission.

## Tenant and asset boundaries

Browser requests use the publishable key and Supabase session. Server entry points verify the session and database functions check the actor again. Mutations validate workspaces and event scopes with RLS or restricted RPCs. Storage assets are private and signed URLs expire after ten minutes. Revocation blocks new restricted template payloads and signed URLs. Previously downloaded files and unexpired signed URLs remain usable.

Uploaded objects use unique paths. A failed write after a successful upload may leave an unattached object. Automated cleanup and retention require an approved policy.

Cloud migration commands target the existing development project only. The database tests run with synthetic fixtures in a rolled-back transaction.
