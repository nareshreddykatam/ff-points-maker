# Poster rendering QA

## Private PNG outputs

Six requested template samples and one certificate candidate were generated with the V2 renderer in a local Chromium canvas from the original private images. The output images are outside the public repository, in the local private review directory `Downloads/FF Points Maker Phase 3 Private Review/generated_pngs/`:

- `original_per-match.png`
- `original_overall_podium.png`
- `original_T2_slots.png`
- `original_paid_slots.png`
- `generated_crimson.png`
- `generated_electric_blue.png`
- `organiser_certificate_candidate.png`

`TEMPLATE_QA_SIDE_BY_SIDE.jpg` compares the six required samples beside their blank sources. The certificate candidate was opened separately. The overall poster’s lower-table crop was inspected and the white-on-white team-name mapping was changed to dark ink before final output. Numeric fields remain readable; all 12 rows are visible. Missing logos preserve the source artwork’s existing white/shield placeholders.

Every sample uses `SAMPLE TEAM NN` and synthetic numeric values. The organizer’s private source files were not copied into the public worktree, and none of these outputs is an official result or a validated production template.

## Renderer checks

| Check | Observed result |
|---|---|
| Six requested design PNGs | 6/6 created as PNGs at source resolution |
| Certificate candidate | 1 candidate created; semantic review pending |
| 12 rows on crimson/blue/per-match/table samples | Rendered with the explicit candidate mappings |
| 13 rows against 12-row capacity | Rejected as `INSUFFICIENT_ROWS` |
| Very long team name | Rejected as `TEXT_OVERFLOW`; no truncation |
| Missing required raw-kills value | Rejected as `TEXT_OVERFLOW`; no zero substitution |
| Numeric zero in raw-kills | Render succeeded; zero is preserved |
| V2 mapping unit tests | 4 passed |
| Existing detector unit tests | 2 passed |
| TypeScript / ESLint / Prettier check | 0 diagnostics / 0 lint messages / 0 format failures |

Visual review confirmed the slot reading order is represented as four columns by three rows, the 12-team podium mapping places each team once, and the generated blue template’s podium has no numeric score boxes. The renderer did not add unsupported scores to those podium panels.

## Limits

The samples were rendered from a synthetic QA data object because no authenticated local event dataset or Supabase connection was available in this worktree. The source application’s SQL standings function includes raw kills and kill points, but no production event was read. No screenshot was uploaded, no score was published, and no official result was created.

The local development server did not start in this environment: the available `Start-Process` route returned “specified module could not be found”; the embedded Next build worker also exited with code 9 because its inherited `NODE_OPTIONS` included a disallowed `--eval`. Thus actual application-route desktop/mobile Playwright checks and the production build remain unverified. No browser pass is claimed for the admin or organiser workflow.
