import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Candidate, Extraction } from "./recognition";

export type OCRJob = {
  id: string;
  url: string;
  extraction?: Extraction;
  failed?: boolean;
};
export async function loadRecognition(
  client: SupabaseClient,
  event: string,
  group: string,
  match: number,
) {
  const [fetched, slots, eventInfo, registered, teams, snaps] =
    await Promise.all([
      client
        .from("screenshot_recognition")
        .select("id,object_path,extraction")
        .eq("group_id", group)
        .eq("match_number", match)
        .order("created_at")
        .limit(60),
      client.from("group_teams").select("team_id").eq("group_id", group),
      client
        .from("events")
        .select("owner_id,organisation_id")
        .eq("id", event)
        .maybeSingle(),
      client
        .from("registered_teams")
        .select("id,name,tag,owner_id,organisation_id")
        .order("name"),
      client
        .from("event_teams")
        .select("id,name,registered_team_id,active")
        .eq("event_id", event),
      client
        .from("event_roster_snapshot")
        .select("team_id,player_id,ign,uid,aliases,team_tag,slot,substitute")
        .eq("event_id", event),
    ]);
  const groupTeams = new Set((slots.data ?? []).map((row) => row.team_id));
  const eventTeams = (teams.data ?? []).filter(
    (team) => team.active && groupTeams.has(team.id),
  );
  const roster: Candidate[] = (snaps.data ?? []).flatMap((row) => {
    const team = eventTeams.find((t) => t.id === row.team_id);
    return team
      ? [
          {
            id: row.player_id,
            teamId: row.team_id,
            teamName: team.name,
            ign: row.ign,
            uid: row.uid,
            aliases: row.aliases,
            tag: row.team_tag,
            slot: row.slot,
            substitute: row.substitute,
          },
        ]
      : [];
  });
  const saved = fetched.data ?? [];
  const links = saved.length
    ? await client.storage.from("match-screenshots").createSignedUrls(
        saved.map((row) => row.object_path),
        600,
      )
    : null;
  const jobs: OCRJob[] = saved.map((row, index) => ({
    id: row.id,
    url: links?.data?.[index]?.signedUrl ?? "",
    extraction: row.extraction?.status === "ready" ? row.extraction : undefined,
    failed: row.extraction?.status === "failed",
  }));
  const directory = (registered.data ?? []).filter(
    (row) =>
      row.owner_id === eventInfo.data?.owner_id &&
      row.organisation_id === eventInfo.data?.organisation_id,
  );
  return { roster, jobs, directory, eventTeams };
}
