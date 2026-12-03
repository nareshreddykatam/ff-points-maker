# Version 2 poster mapping schema

`src/lib/posters/mapping-v2.ts` defines a versioned mapping that coexists with the original four-column mapping and renderer. The v1 path is unchanged. V2 stores image-relative fractions so a mapping is independent of preview size and remains tied to the original source resolution.

## Layouts

- `table`: any count of explicit row fields, including irregular row positions.
- `podium_table`: explicit podium entries plus separate lower-table row entries. A source row can be placed once in each mapped region without being repeated in the data list.
- `slot_list`: independent slot positions; the slot number is a separate field from standings rank.
- `certificate`: individually positioned event and row fields.

Every text placement has a field, source, fractional x/y/width/height, font size, minimum size, color, and alignment. Row placements identify a zero-based `rowIndex`. Logo placements use event, organisation, or team image sources and preserve aspect ratio. Missing optional logos leave the original artwork placeholder visible.

## Field library

The schema distinguishes `rank`, `slot_number`, `match_number`, `team_name`, `matches_played`, `booyahs`, `placement_points`, `raw_kills`, `kill_points`, `total_points`, player fields, match points, qualification status, event, round, group, organisation, date and achievement title. `raw_kills` is not derived from `kill_points`; `slot_number` is not derived from `rank`; numeric zero is valid evidence, while absent and blank required fields fail rendering.

The existing event standings query already returns matches played, Booyahs, placement points, raw kills, kill points and total points. Slot payloads are explicitly augmented with a `slot_number` property in the slots flow. Per-match mapping can use the selected match number as event metadata.

## Validation and rendering

Validation rejects unknown schema versions, invalid layouts, more than 200 text fields, more than 100 logo regions, out-of-bounds coordinates, overlapping boxes on the same source row, invalid field/source combinations, invalid colors/fonts, and invalid capacity. Rendering preserves the source PNG/JPG dimensions and background, validates image size and decoding, blocks missing required evidence and over-capacity rows, and shrinks text only to the configured readable minimum. It never inserts an ellipsis or substitutes missing kills with zero.

The visual Super Admin editor writes this schema, shows an image-relative overlay, and can render a clearly labelled synthetic fit-check. A successful synthetic render is not a semantic approval. Admin approval requires the same mapping JSON that passed the sample fit check and an explicit field-meaning review.

## Compatibility and limits

Existing templates without a `schemaVersion: 2` mapping continue through the original renderer. V2 image assets are private Storage objects. Mappings do not infer column labels: ambiguous fields stay under review. Existing published-result safeguards are not bypassed by poster rendering; the poster API still requests the existing `poster_payload` workflow and authorization.
