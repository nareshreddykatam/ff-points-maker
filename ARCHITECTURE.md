# Proposed architecture

Phase 2 adds a protected workspace, Google PKCE callback, session refresh in the Next.js proxy and authenticated server-side profile actions. Google provider credentials belong in the Supabase Dashboard.

The local demo flows through the same SSR sessions and RLS as interactive authentication. A development-only launcher supplies server-side credentials for the selected test role, verifies loopback, and obtains its Supabase session. The production runtime retains the existing authentication path.

V2 uses a responsive workspace shell and a separate `/admin` layout. The isolated admin demo has its own path-scoped session cookie. The match editor uploads screenshots independently and renders a local preview before switching to a signed Storage URL. Saving a team writes a transactional match revision. The browser renders posters to Canvas and posts the finished PNG to an authenticated attachment endpoint that rechecks event and template permissions.

## Application and deployment

Use one Next.js App Router application with TypeScript and Tailwind CSS. Organise code around identity, organisations, events, slots, scoring, qualification, posters, and platform administration. Use server components for scoped reads and client components for the roadmap editor, import preview, screenshot viewer, score entry, and poster composition.

Use Supabase Auth with Google OAuth and server-side cookie sessions. Resolve the actor and current workspace in a server-only data access layer. Authorise each action and route independently, then query using the user's session so RLS applies. Keep authenticated responses out of shared caches. [Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication) · [Supabase Next.js Auth guide](https://supabase.com/docs/guides/auth/quickstarts/nextjs)

Run Next.js on loopback during development and use a dedicated Supabase Cloud development project for database and API verification. Keep production credentials and data separate. Public website deployment requires separate approval. Evaluate free-tier usage limits, backups and recovery before choosing a production host.

The workspace now provides live summary metrics and event history from RLS-scoped queries. Local release verification uses Chrome at desktop and mobile sizes. Cloud integration verification runs through versioned, transactional SQL suites and the hosted Data API.

## Workflows

V3 runs self-hosted Tesseract.js WebAssembly in the browser. Preprocessing resizes and increases contrast before recognition. Words, regions and confidence populate a review queue. The application matches against event roster snapshots using normalized IGNs, exact UIDs, aliases, tag evidence and guarded fuzzy matching. The organiser confirms results before PostgreSQL recalculates points through the existing revision workflow.

Scrim setup accepts custom integer placement points and defaults the editor fields to zero. The kill multiplier defaults to one. Matches are materialised lazily. Latest submitted revisions feed standings and subsequent drafts leave published scores in place. Ranking uses lowercase name with database C collation provisionally and a stable team ID only when all five product keys tie.

- **Event and roadmap.** Use a shared event model for scrims and tournaments. A scrim can use one round and group internally. A tournament groups matches by round and records explicit links between qualifying groups and destination groups. Validate capacity and route configuration on the server before applying a roadmap update. Event History reads from the same authorised records.
- **Slots and import.** Parse bounded Excel uploads as data, preview row-level validation and revalidate the submitted rows on the server. Commit allocation changes atomically. Represent a team separately from its slot so swaps and replacements preserve the team identity used by historical results.
- **Match entry.** Preload the match roster and rules revision. Use client calculations for immediate feedback. Save via a database transaction that validates the roster, permission, positions and kills, and computes authoritative totals. Use a revision check to detect stale edits. Store screenshot references on matches and use short-lived authorised access to private objects. Track staged uploads so a failed result save can be retried or abandoned uploads cleaned up. A future recogniser can consume approved screenshot references and suggest values for human review.
- **Standings and advancement.** Use a canonical database ranking query for match, group and event standings as applicable. Store raw kills separately from kill points. Advance teams using the same query and atomically record the source ranking, qualifiers, eliminations and destination assignments. Lock affected groups in a consistent order and make retries idempotent. Apply result eligibility and correction rules after approval of B3–B6.
- **Poster rendering.** Produce an authorised export payload that includes a standings snapshot and immutable template version. Render downloadable high-resolution PNGs in the browser using Canvas to limit server compute. Verify bundled or licensed font loading, authorised asset access, image decoding, and memory use on representative mobile devices. Treat downloads as server-authorised operations even when the PNG is generated locally.
- **Platform administration.** Separate platform permissions from organisation membership. Restrict admin operations to explicitly authorised endpoints, record grants and access changes in an audit trail, and define the initial Super Admin bootstrap during foundation.

## Technical dependencies and validation

- Use the Supabase CLI to preview and apply versioned development migrations. Run pgTAP through PostgreSQL and check anonymous denials through the hosted Data API. Roll back test fixtures. Cloud database resets and deletions require explicit approval.
- The linked CLI Management API query ran the transactional pgTAP suite on the development project without a container runtime or a stored database password.
- Obtain Supabase project access, Google OAuth client configuration, and hosting access during implementation. Resolve invite delivery requirements before choosing mail infrastructure.
- Select and pin an Excel parser after reviewing supported formats, licensing, maintenance, resource limits and safe handling of untrusted archives. Select test tooling for domain logic, database/RLS and browser workflows during foundation.
- Establish an image and font asset budget using poster and screenshot prototypes. Defer OCR and invite delivery provider selection to their dependent phases. The approved initial version records manually added direct entries without payment collection.

### Competitive recognition integrity

Layout OCR proposes numeric evidence using two yellow masks with the existing Tesseract worker. Disagreements remain visible as conflicts. The current review gate requires an authorised human to check the source and record a note. The recognition RPC validates coverage and source scope before delegating scoring, and the screenshot audit preserves the extraction snapshot.

### Persistent V4 recognition paths

Reviewed lobby names resolve against a locked group slot in PostgreSQL and create a reusable roster and event snapshot in one transaction. Scoreboard OCR is recorded in the existing private screenshot attempt history. The audited editor rebuilds proposals after reload. Confirmed pairs share a batch ID within the selected match. Distinct numeric values remain unresolved when building the merged proposal.

### Lobby transcription and pair suggestions

Lobby names use bounded single-line crops with two luminance preprocessing variants alongside the existing OCR pass. Review retains alternative transcriptions without selecting between conflicting readings. Complementary scoreboard suggestions use alignment-tolerant masks of the twenty elimination cells in the fixed left panel. An organiser confirms the suggested pair for the selected match. Kill conflicts remain independent of pairing evidence.

### Diagnostic crops and reviewed publication

The optional lobby diagnostic export stays on the client and includes original crops, segmentation variants, character confidence and preprocessing rejection reasons. The result reader obtains right-side labels from the independently scrolling column and withholds clipped rows. Matches with recognition evidence go through audited review before a submitted revision can commit.

### Independent approval and scrim review

Organisation events can enable strict approval. The database captures the option at submission and checks coverage and verification before the transaction commits. A separate authorised organiser approves a strict result. Submission retains the existing scoring engine and revision history.

The scrim review shows missing rosters and scheduled match statuses. OCR pair assignment reuses the preview scans and stores originals privately against the organiser-selected match. Retrying assignment can reuse a source with the same digest in that match.

### Cross-match review and shadow evaluation

The scrim review groups ready evidence by match and confirmed screenshot batch. Draft fields are editable inline and persist through the recognition draft RPC. Merged crop coordinates carry their capture index so the UI uses the correct private signed source. Bulk save writes draft history only. Verified submission still uses the match editor and the common database gate.

The benchmark runner provides shadow mode. The recognition registry and verified datasets are separate inputs. The runner compares browser recognition output with official annotations locally and never calls a publication API.

## V4.1 organiser interface

The workspace shell uses the same four destinations across desktop and mobile. Event section controls group existing server-backed workflows without changing their routes or permission checks. Scrim setup stores basic form progress in the current browser tab for reload recovery. On creation, explicitly checked roster names are linked through the existing lobby roster RPC after group slots are available. Screenshot recognition still runs in the browser with the existing Tesseract pipeline.

## V7 browser inference

The match workspace lazy-loads Tesseract, a 256×144 ONNX detector and two segmented-glyph classifiers. Single-threaded WASM executes locally and can fall back to OCR. On-device observations and edits use a per-match browser key. Shared handoff calls existing private-storage recognition actions and preserves model metadata. Public static files contain model graphs and runtime assets only.
