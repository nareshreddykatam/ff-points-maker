# Phase 5 template and approval QA

## Backend findings

The template upload, private Storage, category selection, setup status, submission, mapping editor, sample-render gating, version history, approval/rejection, and signed-preview code paths already exist on this branch. They depend on the two pending Phase 3 migrations documented in `PHASE5_MIGRATION_PLAN.md`. The local template page now keeps legacy templates available when `review_status` is missing and explicitly disables organizer upload until the schema exists.

The project currently has four templates (three published, one unpublished), zero objects in the private template bucket, and no `super_admin` role. The admin route was previously verified to return 404 for the ordinary owner fixture. Therefore no real upload, review queue, sample mapping, approval/rejection, cross-organisation test, or multi-device retrieval was attempted. No template was promoted to Ready.

## Six requested designs

Phase 3 inventory contains candidate mappings and private PNG samples for the requested six: original per-match standings O1, original overall standings O5, original T2 slot list O2, original paid-scrims slot list O10, generated crimson standings G1, and generated electric-blue podium standings G2. Those prior samples were synthetic renderer checks, not app-generated production posters. The six complete application workflows could not run without applied schema and an authorized Super Admin.

Keep the following fields unapproved until the organizer confirms their meaning: O1 Match, Place and Kills; O5 Match, Booyah, Kills and Place; G1 Place and Kills; G2 Booyah. For O2 and O10, confirm the 4×3 slot reading order and permission to render team logos. Keep PP and KP distinct in G2. No ambiguity was resolved from the standings poster or synthetic sample.

## Approval safeguard

The migration’s review RPC requires a platform admin and a reviewed, non-empty v2 mapping before approval. The admin role count is zero; do not substitute a fixture role or bypass that check. Uploads remain private and unpublished until proper migration and review.
