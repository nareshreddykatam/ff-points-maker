# FF Points Maker

The local application uses the linked Supabase Cloud development project.

## Application

### Approved UI integration preview

The approved UI addendum is isolated behind `FF_APPROVED_UI_ENABLED`. Leave it unset or `0` to use the existing interface; set it to `1` in the local process environment to preview the updated design tokens and local poster intake shell. The UI feature flag defaults off. The approved UI branch does not deploy or modify the production interface.

For browser work without hosted credentials, start the explicitly ephemeral fixture:

```text
npm run dev:ui-fixture
```

Open `http://127.0.0.1:3011`. Fixture writes use a temporary JSON file in the operating system temp directory so server components and actions share the same fixture state. The launcher deletes it on shutdown. The fixture never contacts Supabase and displays a local-fixture banner. Its route is guarded by development mode, explicit opt-in, and numeric loopback host checks. To inspect the local admin view only, set `FF_LOCAL_UI_FIXTURE_ROLE=admin` in the shell before starting. Do not enable the fixture flag in production.

Poster upload currently runs only in the browser and is not persisted. The connected database does not yet provide a private organiser-intake queue and mapping review workflow. See `BACKEND_REQUIREMENTS.md` before enabling persisted uploads.

### Screenshot recognition

Open **Team rosters** to register or import teams. Use the match's roster controls to add a registered team or link an existing event team. Choose the match, upload screenshots, and confirm the detected teams, kills and placements. Tournament submissions still follow the existing approval step. Open **Manual score entry** when the image does not show enough information to score the match.

The roster import accepts CSV and XLSX with **Team** and **IGN** headers. **Tag**, **UID**, **Substitute**, and semicolon-separated **Aliases** are optional. Keep long UIDs as text in Excel. Use **Transfer a registered player** to move a player without losing membership history.

### Local demo

The V2 dashboard starts at [127.0.0.1:3002](http://127.0.0.1:3002). The More menu on mobile contains the owner and staff switch. Open [the separate local admin entry](http://127.0.0.1:3002/admin/demo) to use the admin demo identity. Admin sessions do not replace the workspace session.

Run `npm run dev:demo` and open [the dashboard](http://127.0.0.1:3002). The workspace switch selects the preconfigured owner or staff identity. Use the separate administration entry for Super Admin. Google setup is unnecessary for this mode. The ignored `.env.demo.local` file contains only the dedicated demo account identities and passwords. Keep it local and out of Git. The command binds the development server to numeric loopback. A production build always requires the normal authentication flow.

Use Node.js 24 LTS, npm, and Git. In a terminal with these programs on its PATH, run:

```text
npm ci
npm run dev
```

If an embedded Windows terminal cannot find installed tools, open a fresh Windows Terminal or Command Prompt and check `node --version`, `npm --version`, and `git --version` there. Restart the desktop app if only its child shell lacks PATH.

Open http://127.0.0.1:3000. Protected workspace routes redirect to the login page. If you run on a different port, set `APP_ORIGIN` to the exact loopback origin and allow that origin's callback in Supabase.

## Google sign-in for future authenticated deployments

In Google Cloud, configure the OAuth consent screen and create a Web application OAuth client. Use `https://djfdmekbrgzblaydxtlo.supabase.co/auth/v1/callback` as the Google authorised redirect URI. If the consent screen is in testing mode, add the accounts that will sign in as test users. In Supabase Authentication → Sign In / Providers, enable Google and enter the client ID and secret. Under Authentication → URL Configuration, add `http://127.0.0.1:3000/auth/callback` as a redirect URL. Use the numeric loopback address to match the application origin. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

```text
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

## Supabase Cloud development setup

1. Use the existing dedicated development project `ff-points-maker-dev` (`djfdmekbrgzblaydxtlo`, Mumbai). Keep the Data API enabled for integration checks. [Supabase Dashboard](https://supabase.com/dashboard)
2. Open **Connect** and copy the Project URL and publishable key into the Git-ignored `.env.local` file. **Settings → API Keys** also lists the key. These are the two application values. Keep database passwords and CLI tokens in the password manager or CLI sign-in flow. Secret and service-role keys are unnecessary for Phase 1. Do not paste credentials into chat. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<development-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

3. In the project folder, sign in and link the development project. Use the project ref from the Dashboard and enter the database password if prompted. The commands below use Supabase CLI v2.118.0 syntax.

```text
supabase login
supabase link --project-ref <development-project-ref>
supabase migration list --linked
supabase db push --linked --dry-run --skip-vault
```

4. Confirm the linked project matches the Dashboard ref and the dry run lists only the migrations you reviewed. Investigate unexpected history or conflicts before applying anything. Cloud resets and deletions require explicit approval.

```text
supabase db push --linked --skip-vault
supabase migration list --linked
npm run test:cloud
```

The smoke test uses the publishable key and checks hosted Data API denials across the foundation and feature tables.

5. After confirming the linked development ref, run the transactional pgTAP suite through the linked CLI. Check for the completion row, which is emitted after `finish(true)` succeeds.

```text
supabase db query --linked --file supabase/tests/database/foundation.test.sql -o json
```

For a direct PostgreSQL session, choose **Session pooler** in **Connect**, copy the host and username, and use the project SSL certificate. Enter the database password at the `psql` prompt. [Supabase psql connection guide](https://supabase.com/docs/guides/database/psql)

```text
psql -X -W -v ON_ERROR_STOP=1 "host=<session-pooler-host> port=5432 dbname=postgres user=postgres.<development-project-ref> sslmode=verify-full sslrootcert='<certificate-path>'" -f supabase/tests/database/foundation.test.sql
```

The suites use synthetic users and transaction rollback. Assertion failures raise a SQL error. Local Supabase boot, reset and container-specific checks are outside this workflow. See [TESTING.md](TESTING.md) for all suites and [SECURITY.md](SECURITY.md) for administrator provisioning.

### Local recognition benchmark

Start the loopback demo. Run `node scripts/benchmark-recognition.mjs path-to-private-manifest.json`. Pass a previous report as the second argument to list fields that regressed. Keep real captures, aliases and ground truth outside Git.

The manifest has a loopback scrim `url`, an optional report `output` path, and a `datasets` array. Each dataset has an `id`, `lobby` and `result` file lists, optional `slots` and `manualCorrections`, and a list of `fields`. Files can be absolute or relative to the manifest. Each field has a stable `id`, a `kind` and a verified `expected` value. Use `null` for an unannotated field. Supported kinds are `slot`, `lobbyName`, `placement`, `resultName`, `kills` and `pair`. Use `number` for the slot or placement and `position` for the 1-based player position. `capture` selects a 1-based result image, and `captures` provides two 1-based image indexes for a pair comparison. Pair ground truth is Boolean. Manual corrections are reported separately. The runner reads browser evidence without assigning screenshot groups to matches or saving results.

A benchmark dataset can specify a `folder` relative to the manifest. Within it, `lobby` and `result` can each be a directory or an explicit array of file paths. Directory mode uses lexicographic filename order for capture indexes. Use an explicit array when that order does not match the annotated capture indexes. Use `slotList` for a text file and `groundTruth` for a JSON file containing the field annotations and any manual corrections. The report includes totals by field kind and status.

### Read-only shadow comparisons

Add a `shadow` object to a benchmark dataset with `registry`, `verifiedRoster`, `verifiedKills`, `verifiedPoints` and `matchCaptures` filenames relative to its folder. Also specify `slotList`, `lobby` and `result` on the dataset. Shadow files are nonempty JSON arrays. The registry contains stable `id`, `teamId`, `teamName`, `ign` and optional `aliases` entries known before recognition. Verified roster records contain `id` and `teamId`. Keep the registry separate from the verified roster, kills and points files.

Each verified-kills entry has a `match` number and a `teams` array containing team `id`, `placement` and `players` with stable `id` and `kills`. Verified points entries use the same match number and team IDs with `points` and `rank`. Match captures entries have `match` and a `captures` list of 1-based result image indexes. Include `shadow.rules` with 12 `placements` values and a kill `multiplier`. The runner reports incomplete files before recognition, generates field comparisons and coverage, and records elapsed batch time. Keep real inputs and outputs outside Git.
