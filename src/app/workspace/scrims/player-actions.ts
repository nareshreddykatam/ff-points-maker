"use server";

import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import type { MatchEntry } from "@/lib/events/player-entry";

export async function stageScreenshot(
  event: string,
  group: string,
  match: number,
  form: FormData,
) {
  const { client } = await requireSession();
  const file = form.get("screenshot");
  if (
    !uuidPattern.test(event) ||
    !uuidPattern.test(group) ||
    !Number.isInteger(match) ||
    match < 1 ||
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > 10485760 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    return { error: "Choose a PNG, JPEG or WebP file up to 10 MB." };
  const object = `${event}/${group}/${match}/${crypto.randomUUID()}`;
  const storage = client.storage.from("match-screenshots");
  const uploaded = await storage.upload(object, file, {
    contentType: file.type,
  });
  if (uploaded.error)
    return {
      error: "Upload failed. Check your connection and match permissions.",
    };
  const attached = await client.rpc("attach_match_screenshot", {
    target_group: group,
    match_no: match,
    object,
  });
  if (attached.error)
    return {
      error: "The image uploaded but could not be attached to this match.",
    };
  const result = await storage.createSignedUrl(object, 600);
  return {
    object,
    url: result.data?.signedUrl,
    error: result.error
      ? "The image was saved. Refresh to reopen the preview."
      : undefined,
  };
}

export async function savePlayerResult(
  group: string,
  match: number,
  version: number,
  finalize: boolean,
  rows: MatchEntry[],
  object: string | null,
  verificationReason?: string,
  absent: string[] = [],
) {
  const { client } = await requireSession();
  if (
    !uuidPattern.test(group) ||
    !Number.isInteger(match) ||
    match < 1 ||
    !Number.isInteger(version) ||
    version < 0 ||
    !Array.isArray(rows) ||
    rows.length < 1 ||
    rows.length > 12 ||
    rows.some(
      (row) =>
        !row ||
        !uuidPattern.test(row.team_id) ||
        !Number.isInteger(row.placement) ||
        row.placement < 1 ||
        row.placement > 12 ||
        (row.players === null &&
          (row.kills === null ||
            !Number.isInteger(row.kills) ||
            row.kills < 0 ||
            row.kills > 2147483647)) ||
        (row.players !== null &&
          (!Array.isArray(row.players) ||
            row.players.length > 6 ||
            row.players.some(
              (player) =>
                !player ||
                !Number.isInteger(player.kills) ||
                player.kills < 0 ||
                typeof player.name !== "string" ||
                !player.name.trim() ||
                player.name.length > 80,
            ))),
    )
  )
    return { error: "Check team placements and player names and kills." };
  if (
    finalize &&
    verificationReason !== undefined &&
    (!verificationReason ||
      verificationReason.trim().length < 8 ||
      verificationReason.trim().length > 500)
  )
    return { error: "Enter a verification reason." };
  if (absent.length > 12 || absent.some((id) => !uuidPattern.test(id)))
    return { error: "Check the absent teams." };
  const { data, error } = await client.rpc("save_manual_match", {
    target_group: group,
    match_no: match,
    expected_version: version,
    finalize,
    rows,
    screenshot: object,
    absent,
    reason: verificationReason ?? null,
  });
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : error.code === "23505"
            ? "Placements and players must be unique."
            : error.code === "42501"
              ? "Your account cannot enter results for this match."
              : error.code === "23514" || error.code === "22003"
                ? "Check that placements and kill totals are within the supported range."
                : "The result could not be saved. Reload if another editor changed this match.",
    };
  const attached = await client
    .from("match_lineups")
    .select("team_id,slot,player_id")
    .eq("group_id", group)
    .eq("match_number", match)
    .eq("version", data);
  return { version: Number(data), identities: attached.data ?? [] };
}

export async function saveTeamTags(event: string, team: string, text: string) {
  if (!uuidPattern.test(event) || !uuidPattern.test(team) || text.length > 600)
    return { error: "Check the team and its tags." };
  const tags = text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  if (tags.length > 12 || tags.some((tag) => tag.length > 40))
    return { error: "Use up to 12 tags, each 40 characters or shorter." };
  const { client } = await requireSession();
  const { error } = await client.rpc("set_event_team_tags", {
    target: event,
    team,
    tags,
  });
  if (error)
    return {
      error:
        error.code === "42501"
          ? "You do not have permission to edit team tags."
          : "Could not save team tags. Try again.",
    };
  return { tags };
}

export async function removeEndReference(
  group: string,
  match: number,
  object: string,
) {
  if (
    !uuidPattern.test(group) ||
    !Number.isInteger(match) ||
    match < 1 ||
    !object ||
    object.length > 255
  )
    return { error: "Invalid End SS reference." };
  const { client } = await requireSession();
  const { error } = await client.rpc("remove_match_screenshot_reference", {
    target_group: group,
    match_no: match,
    object,
  });
  return error
    ? {
        error:
          error.code === "42501"
            ? "You cannot edit End SS for this match."
            : "Could not remove this reference. Refresh and try again.",
      }
    : {};
}
