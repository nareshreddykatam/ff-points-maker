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
  if (finalize && !verificationReason) {
    const groupResult = await client
      .from("event_groups")
      .select("event_id")
      .eq("id", group)
      .single();
    const event =
      groupResult.data &&
      (await client
        .from("events")
        .select("strict_approval")
        .eq("id", groupResult.data.event_id)
        .single());
    if (!event || event.error || event.data.strict_approval)
      return {
        error: "Enter a verification reason for this strict approval match.",
      };
    verificationReason = "Manual match saved by the organiser.";
  }
  const values = {
    target_group: group,
    match_no: match,
    expected_version: version,
    finalize,
    rows,
    screenshot: object,
  };
  const { data, error } =
    finalize && verificationReason
      ? await client.rpc("submit_verified_player_match", {
          target_group: group,
          match_no: match,
          expected_version: version,
          rows,
          screenshot: object,
          reason: verificationReason,
        })
      : await client.rpc("save_player_match", values);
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
