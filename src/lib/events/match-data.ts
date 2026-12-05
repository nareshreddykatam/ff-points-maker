import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LineupRow } from "./player-entry";

export async function readMatchExtras(
  client: SupabaseClient,
  event: string,
  group: string,
  match: number,
  version: number,
  legacy: string | null,
) {
  const [
    lineup,
    defaults,
    image,
    leaders,
    branding,
    progress,
    savedReferences,
    taggedTeams,
    absenceRows,
  ] = await Promise.all([
    client
      .from("match_lineups")
      .select("team_id,slot,player_id,player_name,kills")
      .eq("group_id", group)
      .eq("match_number", match)
      .eq("version", version),
    client.rpc("player_defaults", { target: event }),
    client
      .from("match_screenshot_latest")
      .select("object_path")
      .eq("group_id", group)
      .eq("match_number", match)
      .maybeSingle(),
    client.rpc("player_leaderboard", { target: event, target_group: group }),
    client
      .from("event_teams")
      .select("id,logo_path")
      .eq("event_id", event)
      .not("logo_path", "is", null),
    client.rpc("group_progress", { target: event }),
    client
      .from("match_screenshot_references")
      .select("object_path,removed_at")
      .eq("group_id", group)
      .eq("match_number", match)
      .order("uploaded_at"),
    client.from("event_teams").select("id,player_tags").eq("event_id", event),
    client
      .from("match_absences")
      .select("team_id")
      .eq("group_id", group)
      .eq("match_number", match)
      .eq("version", version),
  ]);
  const saved = savedReferences.data ?? [];
  const removed = new Set(
    saved
      .filter((reference) => reference.removed_at)
      .map((reference) => reference.object_path),
  );
  const preferred = image.data?.object_path ?? legacy;
  const paths = [
    ...new Set([
      ...(preferred && !removed.has(preferred) ? [preferred] : []),
      ...saved
        .filter((reference) => !reference.removed_at)
        .map((reference) => reference.object_path),
    ]),
  ];
  const object = paths[0] ?? null;
  const signed = paths.length
    ? await client.storage
        .from("match-screenshots")
        .createSignedUrls(paths, 600)
    : null;
  const references = (signed?.data ?? []).flatMap((item) =>
    item.path && item.signedUrl
      ? [{ object: item.path, url: item.signedUrl }]
      : [],
  );
  const assets = branding.data ?? [];
  const urls = assets.length
    ? await client.storage.from("event-branding").createSignedUrls(
        assets.map((asset) => asset.logo_path),
        600,
      )
    : null;
  return {
    object,
    screenshot: references.find((item) => item.object === object)?.url ?? null,
    references,
    absentTeams: (absenceRows.data ?? []).map((item) => item.team_id as string),
    tags: Object.fromEntries(
      (taggedTeams.data ?? []).map((team) => [
        team.id,
        (team.player_tags ?? []) as string[],
      ]),
    ),
    lineup: (lineup.data ?? []) as LineupRow[],
    defaults: (defaults.data ?? []) as LineupRow[],
    leaders: leaders.data ?? [],
    completed:
      progress.data?.find(
        (item: { group_id: string }) => item.group_id === group,
      )?.completed ?? 0,
    logos: Object.fromEntries(
      assets.map((asset, index) => [
        asset.id,
        urls?.data?.[index]?.signedUrl ?? undefined,
      ]),
    ),
  };
}
