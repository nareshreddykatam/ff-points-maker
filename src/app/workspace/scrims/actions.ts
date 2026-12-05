"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { integer, uuidPattern } from "@/lib/events/input";
import { eventScoring } from "@/lib/events/scoring";

import { confirmLobbyRoster } from "./lobby-actions";
import { validateSlots } from "@/lib/events/slot-list";

const home = "/workspace/scrims";
const allowedImages = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function createScrim(organisation: string | null, form: FormData) {
  const { client } = await requireSession();
  const name = String(form.get("name") ?? "").trim();
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  const organiser = String(form.get("organiser") ?? "").trim();
  const stage = String(form.get("stage") ?? "").trim();
  const matches = integer(form.get("matches"));
  const teams = String(form.get("teams") ?? "")
    .split(/\r?\n/)
    .map((n) => n.trim());
  const scoring = eventScoring(form);
  if (
    !name ||
    name.length > 120 ||
    (date !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(date)) ||
    (time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) ||
    organiser.length > 120 ||
    stage.length > 80 ||
    !matches ||
    matches < 1 ||
    validateSlots(
      teams.map((name, index) => ({ name, number: index + 1 })),
      12,
    ).length ||
    !scoring
  )
    redirect(home + "?notice=invalid");
  const input = {
    event_name: name,
    starts_on: date || null,
    starts_at: time || null,
    organiser,
    stage,
    target: organisation,
    matches,
    team_names: teams,
    ...scoring,
  };
  const { data, error } = await client.rpc("create_scheduled_scrim", input);
  if (error || !data) redirect(home + "?notice=failed");
  const logos = teams
    .map((team, index) => ({ team, file: form.get(`logo-${index}`) }))
    .filter((entry) => entry.file instanceof File && entry.file.size > 0);
  let logoFailed = false;
  if (logos.length) {
    const roster = await client
      .from("event_teams")
      .select("id,name")
      .eq("event_id", data);
    for (const { team, file } of logos) {
      const id = roster.data?.find((row) => row.name === team)?.id;
      if (
        !id ||
        !(file instanceof File) ||
        file.size > 2097152 ||
        !allowedImages.has(file.type)
      ) {
        logoFailed = true;
        continue;
      }
      const path = `${data}/teams/${id}/${crypto.randomUUID()}`;
      const upload = await client.storage
        .from("event-branding")
        .upload(path, file, { contentType: file.type });
      const stored = upload.error
        ? upload
        : await client.rpc("set_team_logo", {
            event: data,
            team: id,
            object_path: path,
          });
      if (stored.error) logoFailed = true;
    }
  }
  let rosterFailed = false;
  const setups = teams.flatMap((_, index) => {
    const raw = form.get(`setup-roster-${index + 1}`);
    if (typeof raw !== "string" || raw.length > 1500) return [];
    try {
      const names: unknown = JSON.parse(raw);
      return Array.isArray(names) ? [{ slot: index + 1, names }] : [];
    } catch {
      return [];
    }
  });
  if (setups.length) {
    const group = await client
      .from("event_groups")
      .select("id,group_teams(slot,team_id)")
      .eq("event_id", data)
      .maybeSingle();
    for (const setup of setups) {
      const team = group.data?.group_teams.find(
        (item) => item.slot === setup.slot,
      );
      const result =
        group.data && team
          ? await confirmLobbyRoster(
              group.data.id,
              setup.slot,
              team.team_id,
              setup.names,
            )
          : null;
      if (!result || result.error) rosterFailed = true;
    }
  }
  if (rosterFailed) redirect(`${home}/${data}?view=teams&notice=roster-setup`);
  if (logoFailed) redirect(`${home}/${data}?notice=team-error`);
  redirect(`${home}/${data}`);
}

export async function saveMatch(
  kind: "scrim" | "tournament",
  eventId: string,
  groupId: string,
  match: number,
  version: number,
  existingScreenshot: string | null,
  form: FormData,
) {
  const { client } = await requireSession();
  const path =
    kind === "tournament"
      ? `/workspace/tournaments/${eventId}/${groupId}?match=${match}`
      : `${home}/${eventId}?match=${match}`;
  const ids = form.getAll("team");
  const finalize = form.get("status") === "submit";
  const rows = ids.map((id) => ({
    team_id: String(id),
    placement: integer(form.get(`placement-${id}`)),
    kills: integer(form.get(`kills-${id}`)),
  }));
  const places = rows.flatMap((row) =>
    row.placement === null ? [] : [row.placement],
  );
  if (
    !rows.length ||
    rows.length > 12 ||
    new Set(ids).size !== ids.length ||
    rows.some(
      (row) =>
        !uuidPattern.test(row.team_id) ||
        (row.placement !== null && (row.placement < 1 || row.placement > 12)) ||
        (row.kills !== null && row.kills < 0) ||
        (finalize && (row.kills === null || row.placement === null)),
    ) ||
    new Set(places).size !== places.length
  )
    redirect(path + "&notice=invalid");
  let object = existingScreenshot;
  const image = form.get("screenshot");
  if (image instanceof File && image.size > 0) {
    if (image.size > 10485760 || !allowedImages.has(image.type))
      redirect(path + "&notice=image");
    object = `${eventId}/${groupId}/${match}/${crypto.randomUUID()}`;
    const { error } = await client.storage
      .from("match-screenshots")
      .upload(object, image, { contentType: image.type });
    if (error) redirect(path + "&notice=image");
  }
  const values = {
    target_group: groupId,
    match_no: match,
    expected_version: version,
    finalize,
    rows,
    screenshot: object,
  };
  const { error } = finalize
    ? await client.rpc("submit_verified_team_match", {
        ...values,
        reason: String(form.get("verification_reason") ?? ""),
      })
    : await client.rpc("save_match", values);
  redirect(
    path +
      "&notice=" +
      (error ? "conflict" : finalize ? "submitted" : "draft") +
      (error?.code === "P0001"
        ? "&detail=" + encodeURIComponent(error.message)
        : ""),
  );
}

export async function updateTeam(
  eventId: string,
  groupId: string,
  teamId: string | null,
  form: FormData,
) {
  const { client } = await requireSession();
  const remove = form.get("mode") === "remove";
  const name = String(form.get("name") ?? "").trim();
  if (!remove && (!name || name.length > 80))
    redirect(`${home}/${eventId}?notice=invalid`);
  const { error } = await client.rpc("update_scrim_team", {
    target_group: groupId,
    team_key: teamId,
    team_name: name,
    remove_team: remove,
  });
  redirect(`${home}/${eventId}?notice=${error ? "team-error" : "team-saved"}`);
}

export async function uploadTeamLogo(
  eventId: string,
  teamId: string,
  form: FormData,
) {
  const { client } = await requireSession();
  const path = `${home}/${eventId}`;
  const logo = form.get("logo");
  if (
    !(logo instanceof File) ||
    logo.size === 0 ||
    logo.size > 2097152 ||
    !allowedImages.has(logo.type)
  )
    redirect(path + "?notice=image");
  const object = `${eventId}/teams/${teamId}/${crypto.randomUUID()}`;
  const upload = await client.storage
    .from("event-branding")
    .upload(object, logo, { contentType: logo.type });
  if (upload.error) redirect(path + "?notice=image");
  const { error } = await client.rpc("set_team_logo", {
    event: eventId,
    team: teamId,
    object_path: object,
  });
  redirect(path + "?notice=" + (error ? "team-error" : "team-saved"));
}
