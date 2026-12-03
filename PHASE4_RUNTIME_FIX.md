# Phase 4 runtime diagnosis

## Finding

The environment-provided Node.js is v24.18.1, matching the repository requirement (>=24 <25). The reported CSPRNG failure came from the embedded PowerShell process environment omitting Windows system variables, especially `SystemRoot`. Supplying `SystemRoot=C:\Windows` only to a child shell made `crypto.randomBytes` succeed. NodeRepl, with the normal Windows environment, also succeeds.

## Resolution and verification

No RNG workaround, machine-wide environment change, package reinstall, or dependency change was made. The local UI fixture is responding at http://127.0.0.1:3011 and uses disposable local JSON, not Supabase. Node v24.18.1; production build passed; 60 Node tests passed; TypeScript and ESLint passed. Repository-wide Prettier check flags 146 files; no mass formatting was applied.
