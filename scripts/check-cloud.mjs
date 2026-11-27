import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { readSupabaseConfig } from "../src/lib/supabase/config.ts";

const { url, publishableKey } = readSupabaseConfig(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

assert.match(new URL(url).origin, /^https:\/\/[a-z0-9]+\.supabase\.co$/);
assert.ok(
  publishableKey.startsWith("sb_publishable_"),
  "Use the project's publishable key.",
);

const client = createClient(url, publishableKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
  global: {
    fetch: (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(15_000) }),
  },
});

for (const relation of [
  "profiles",
  "platform_roles",
  "organisations",
  "organisation_members",
  "member_permissions",
  "events",
  "event_groups",
  "scoring_rules",
  "event_teams",
  "group_teams",
  "result_revisions",
  "match_results",
  "organisation_invitations",
  "audit_events",
  "tournament_rounds",
  "advancement_routes",
  "qualification_runs",
  "poster_templates",
  "poster_template_versions",
  "poster_template_grants",
  "platform_audit_events",
  "players",
  "team_player_memberships",
  "match_lineups",
  "match_screenshot_latest",
  "registered_teams",
  "registered_players",
  "registered_memberships",
  "event_roster_snapshot",
  "screenshot_recognition",
  "recognition_reviews",
  "recognition_attempt_history",
  "manual_result_verification",
]) {
  test(`cloud Data API denies anonymous reads of ${relation}`, async () => {
    const { data, error, status } = await client
      .from(relation)
      .select("*")
      .limit(1);
    assert.ok(
      [401, 403].includes(status) && error?.code === "42501",
      `Expected a PostgreSQL privilege denial for ${relation}. Got HTTP ${status} (${error?.code ?? "no SQLSTATE"}).`,
    );
    assert.equal(data, null);
  });
}
