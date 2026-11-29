# V7.4 roster persistence and reuse

## Existing persistent data

The current schema already supports reusable rosters without a migration:

- `registered_teams` and `registered_players` store reusable identities and aliases.
- `registered_memberships` stores team membership, slots 1–6, and the substitute flag.
- `event_roster_snapshot` preserves each event’s exact team, player, display name, aliases, slot, and substitute state.
- `confirm_lobby_roster` registers a reviewed lobby roster, while `link_registered_team` snapshots an existing registered roster into an event.
- `match_lineups` remains match-, version-, and team-specific for active player assignments and kill attribution.

These tables and procedures were inspected in the existing migrations. V7.4 adds no database migration or data write.

## Recognition evidence reuse

Lobby screenshot OCR templates are now cached in browser local storage under an event/group key plus a fingerprint of the registered roster. The cache is reused across match pages and invalidated when the roster identity or aliases change. The legacy match-specific cache is read once and migrated to the shared key. This prevents repeatedly OCRing the same three lobby screenshots during one browser workflow. The cache is local to that browser; it does not replace the persistent, organizer-confirmed roster records.

The six-pair Chromium run registered the three lobby images once in 6.145 seconds and reused that evidence for matches 2–6. Its browser request guard recorded no non-read request. No screenshots or private recognition output were committed.

## Verification limit

The isolated shared-workspace fixture available for the browser run had team labels corresponding to 11 of the 12 reference slots, but no matching registered player names for the screenshot set. Consequently, actual UI recognition proposed zero teams and zero provisional scores. The four stage-B/C provisional groups were produced separately using a controlled roster built from the OCR candidates in the lobby screenshots and the supplied slot mapping. Those names remain AI-assisted and unconfirmed; this is not proof that persistent roster matching is accurate on a real confirmed registry.
