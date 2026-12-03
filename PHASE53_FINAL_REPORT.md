# Phase 5.3 backend verification

## Migration preflight

The connected project is ff-points-maker-dev, ref djfdmekbrgzblaydxtlo, in ap-south-1. It is healthy and has 22 migrations through 20261127131758, four template records, four versions and zero objects in the private template bucket. The bucket is private and has a 5 MiB limit.

| File                                            | Verified SHA-256                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| 20261203000100_private_poster_template_capacity | ee9476e99cc08d27f3d64c3f496212693b5865dba21f82ecfd7d3ed18f9d5143 |
| 20261203000200_organiser_poster_templates       | 78e6f5b2f874bd844de3a8c335574a7ffb97035c96343d9700d9375f6a2b0392 |
| Private Phase 5.1 recovery snapshot             | 3dea8ea008ab61a6d0a7934b72107fc389adbbb65db01b762ba8159f37e64570 |

## Approval gate finding

The reviewed organiser-template RPC is executable by authenticated callers and checks the explicit Super Admin role. However, its database approval check accepts a schemaVersion 2 mapping with a single text field containing only a key. The existing phase52_template_review SQL test uses exactly that incomplete mapping and successfully publishes it. Requiring the current private image path does not validate the mapping's field coordinates or required fields. The application validates these details before calling the RPC, but a direct authorised RPC call can bypass that application validation. The approved files remain unapplied under the requested stop condition. Correcting the SQL changes the approved hashes.

## Owner acceptance

The development administrator sign-in page responded at http://127.0.0.1:3012/login/admin-setup. Sign-in requires the owner to enter their password in the browser. The organiser entry point is http://127.0.0.1:3012/workspace and requires an authorised session.

For manual scoring, open an event group and match, select Manual score entry, enter placements and kills, review the revision and submit. For templates, upload from the organiser's Templates page, open the review queue as Super Admin, check the mapping against sample output, and approve or reject. Confirm Ready status in a separate organiser session, generate the poster and inspect the downloaded PNG.

Before production readiness, resolve the database approval gap, reissue and approve the SQL hashes, apply in order, and verify RLS and the hosted lifecycle. The six PNG examples, independent-session persistence and continuous 72-team tournament browser run remain pending. Earlier database and fixture evidence is documented in Phase 5.2.

## Phase 5.3 regression results

All 61 unit tests passed. TypeScript, ESLint and the local production build passed. Chromium displayed the secure sign-in button without document overflow at 320, 360, 390, 430, 768 and 1440 px. These viewport checks cover the sign-in form. The authenticated workspace checks and updated hosted database suites remain pending.
