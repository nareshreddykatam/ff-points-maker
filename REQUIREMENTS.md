# FF Points Maker requirements

FF Points Maker is the working name for a responsive desktop and mobile Free Fire esports tournament management application.

## Decisions approved on 2026-11-26

- V2 uses one-team-at-a-time score entry with six optional player slots. Player results are separate from historical team-only scores.
- Platform administration is a separate application area. Local demo entry grants only the existing demo-scoped identity.

- Local development opens the dashboard using dedicated demo identities. The normal authentication architecture remains available for a future release. Demo access is restricted to the development runtime and numeric loopback.

- Phase 1 uses a dedicated Supabase Cloud development project and a locally served website. Cloud database resets and deletions require explicit approval.

- Paid slots initially mean manually added direct-entry teams. Payment collection and payment gateway integration are outside the initial version. Slot capacity, eligibility, and replacement effects remain open under B6.
- Initial score entry is manual with a large screenshot preview. Automatic screenshot recognition is a future feature.
- The exact five-level ranking order below remains approved. The internal ID resolves complete ties. Locale remains open under B4.
- The implementation brief authorises Phases 2–9 and specifies a stable internal ID as the final fallback when all five ranking keys match. It authorises manual payment status for direct entries, with no payment collection.

| Area                        | Required behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and dashboard      | Sign in with Google. Support individual accounts, organisations with multiple staff, and a separate platform Super Admin role. Dashboard sections are Daily Scrims, Tournaments, Organisations, Templates, and Event History.                                                                                                                                                                                                                                                                      |
| Daily Scrims                | Create sessions with any positive match count and at most 12 teams per match. Configure position points and default to one point per kill. Compute individual match and overall standings and download each as a professional poster.                                                                                                                                                                                                                                                              |
| Tournaments                 | Configure total registered slots, a custom sequence of rounds through Grand Finals, round names, groups, match counts, and qualification counts per group. Cap groups at 12 teams. Build and edit the roadmap visually. Automatically advance qualifiers and mark the remaining teams eliminated. Support paid slots, direct entries, intermediate-round replacements, and authorised manual slot allocation.                                                                                      |
| Slot management             | Import Excel team lists and flag duplicates and missing information. Randomly distribute teams into groups of up to 12. Allow reshuffling, swapping, adding, removing, and editing teams. Download group-wise slot lists.                                                                                                                                                                                                                                                                          |
| Organisations               | Owners invite staff and assign separate permissions to create tournaments, manage slots, enter points, edit results, approve results, and download tables. Strictly isolate organisation data.                                                                                                                                                                                                                                                                                                     |
| Match points entry          | Show a large match-end screenshot beside the result table on desktop and provide a usable stacked layout on mobile. Upload, zoom, and view screenshots fullscreen. Load registered teams automatically, select positions from dropdowns, enter kills manually, and prevent duplicate positions. Compute placement points, kill points, total points, and Booyahs. Store screenshots with results, support editing and match navigation, and prepare an extension point for screenshot recognition. |
| Standings and qualification | Apply the ranking order below to every match table, overall table, and qualification calculation.                                                                                                                                                                                                                                                                                                                                                                                                  |
| Templates and posters       | Export high-resolution PNGs for single matches and overall standings. Include rank, team name, Booyahs, placement points, kill points, and total points. Support custom backgrounds, fonts, colours, logos, branding, public and restricted templates, and individual access or use grants administered by Super Admin.                                                                                                                                                                            |
| Super Admin                 | Manage platform-level access, users, organisations, template availability, and template permission grants and revocations.                                                                                                                                                                                                                                                                                                                                                                         |

## Required ranking order

1. Total points descending.
2. Total kills descending, using raw kills.
3. Booyahs descending.
4. Placement points descending.
5. Team name alphabetically A–Z.

## V3 update on 2026-11-27

V3 uses permanent registration and screenshot recognition as the primary workflow. Missing or uncertain fields stay in review. An organiser submits recognised results after review. Existing tournament approval and qualification rules still apply.

Tournament approvals require a complete match roster. Staff cannot approve their own submissions. The personal event owner or organisation owner can approve their own when operating alone. Approved corrections after finalisation require an explicit reason and preserve the advancement snapshot and existing slots.

## Open business decisions

| ID  | Decision to approve                                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Whether individuals can own both event types, whether events can transfer between workspaces, and who can see Event History.                                                                                     |
| B2  | Which Excel formats, sheets and fields to accept, what constitutes a duplicate team, whether valid rows can be imported alongside invalid rows, and the group-list download format.                              |
| B3  | Default placement schedule, scoring value ranges and precision, how scoring edits affect existing matches, and treatment of missing results, penalties, ties in placement, and disqualifications.                |
| B4  | Final alphabetical locale and accent handling. Current ordering lowercases names with C collation and uses a stable team ID after the five product keys tie.                                                     |
| B5  | Whether standings may be provisional, when approval is required, whether staff may approve their own entries, and how corrections propagate after advancement or publication.                                    |
| B6  | How source groups map to destination groups, how to handle undersized or oversubscribed groups, and how teams with direct or paid entries or replacements affect qualification, capacity, and historical points. |
| B8  | Staff invitation delivery and expiry, owner transfer, staff read permissions, and whether separate permissions are needed for scrims, roadmap edits, screenshot access, and branding.                            |
| B9  | Whether public templates are visible or usable without sign-in, whether access and use are separate rights, what revocation does to existing exports, and who can create or edit templates.                      |
| B10 | Admin powers for suspension, deletion and restoration, whether exceptional access to tenant content is needed, retention rules, and who can see public results if publishing is required.                        |
| B11 | How many screenshots can be associated with a match, what makes a result complete, and whether multiple scrim matches may use different team lineups.                                                            |

### V4 submission auditing and shadow evaluation

Manual and recognition-assisted submissions require a revision-scoped verification record. Standard manual-only submissions can omit a screenshot. Strict mode retains its evidence and independent approval requirements. Shadow comparisons use a local benchmark dataset and must never change official standings.

## V4.1 organiser experience

Approved on 27 November 2026. Primary workspace navigation has four destinations: Home, Scrims, Tournaments and More. Use dedicated creation views and keep secondary controls in the relevant event section. Scrim setup supports pasting slots, spreadsheet import, and explicit roster confirmation before event creation. Match results, standings and posters have distinct organiser-facing entry points. Existing scoring, approval, OCR and sharing rules still apply.

## V7 experimental recognition

The approved V7 release adds optional AI Recognition Beta inside scrim and tournament match screens. Browser drafts stay local by default. An explicit shared-review action sends originals through the existing audited workflow. Manual entry and the approved ranking and publication policies remain authoritative. The running beta must show unresolved evidence and its active inference mode.
