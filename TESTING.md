# Local verification

## Application

```text
npm ls --depth=0
npm audit --audit-level=high
npm run lint
npm run format:check
npm run build
npm run typecheck
npm test
npm run test:cloud
```

## Cloud database

Use only the verified linked development project. Run each `*.test.sql` file from `supabase/tests/database` using the linked CLI. Each file reports a completion row only after its pgTAP plan passes. Fixtures roll back inside the same transaction.

```text
supabase db query --linked --file supabase/tests/database/qualification.test.sql -o json
```

The 72-team test uses six qualifying groups of 12 and three destination groups. It verifies 36 distinct advancements, approval gating, retry behaviour and correction controls.

## Browser

Start the production build on loopback and run `npm run test:browser` with Chrome available. Set `BROWSER_EXECUTABLE` to use a specific installed browser, `APP_ORIGIN` to match the running server if needed and `BROWSER_ARTIFACT_DIR` to store PNG evidence outside the repository.

The signed-in script uses an isolated, confirmed password test identity issued by Supabase Auth. It does not change the application's Google-only login screen. Supply `FF_TEST_EMAIL` and `FF_TEST_PASSWORD` temporarily in the test process environment. After the run, remove the disposable identity and its synthetic event and Storage objects. Live Google OAuth requires the separately configured provider and redirect allowlist.
