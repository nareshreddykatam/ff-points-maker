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
