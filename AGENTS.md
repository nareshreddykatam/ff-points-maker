# FF Points Maker contributor instructions

The user approved Phase 1 and authorised Phases 2–9 in sequence with verification, documentation and milestone commits. Keep the website on loopback and use only the linked development project.

V2 places platform administration under `/admin`, outside normal workspace navigation. Use `/admin/demo` only on the loopback development server.

- Use [REQUIREMENTS.md](REQUIREMENTS.md) for product behavior, [ARCHITECTURE.md](ARCHITECTURE.md) for technical design, [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) for relationships and security, and [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for sequencing and verification.
- Treat open business decisions as pending. Seek approval before encoding a default that changes scoring, qualification, payment, publication, or access semantics.
- Keep the documents current in the same change as affected behavior, interfaces, migrations, permissions, or phase gates. Record the date and outcome of approved decisions in the owning document and update related documents.
- Validate identity and permission at each server entry point and enforce tenant boundaries in PostgreSQL and Storage. Keep privileged keys server-only and use synthetic fixtures. Never commit credentials or actual match screenshots.
- Put schema changes and policy changes in versioned migrations. Verify constraints, rollback or recovery behavior, and cross-tenant denial before release.
- Run the foundation checks in README.md and extend verification for scoring, ranking, qualification, and authorization as those features are implemented.

## V4.1 workflow checks

Keep Home, Scrims, Tournaments and More as the primary navigation. Preserve server-side workflow checks when moving actions between sections. Test new creation and result flows with synthetic fixtures in the shared development workspace.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## V7 release scope

The user explicitly authorized the existing Vercel production domain for this beta after preview and regression verification. Keep the experimental V6 lab on loopback. Keep screenshots and private QA artifacts outside Git, preserve manual entry, and require explicit opt-in for shared recognition uploads.
