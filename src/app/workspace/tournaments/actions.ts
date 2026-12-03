"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { integer, uuidPattern } from "@/lib/events/input";

const base = "/workspace/tournaments";
const payments = ["not_applicable", "pending", "paid"];

export async function createTournament(form: FormData) {
  const { client } = await requireSession();
  const organisation = String(form.get("organisation") ?? "");
  const points = Array.from({ length: 12 }, (_, i) =>
    integer(form.get(`p${i + 1}`)),
  );
  const name = String(form.get("name") ?? "").trim();
  const slots = integer(form.get("slots"));
  const multiplier = Number(form.get("multiplier"));
  if (
    !name ||
    name.length > 120 ||
    !slots ||
    slots < 1 ||
    points.some((p) => p === null) ||
    !Number.isFinite(multiplier) ||
    multiplier < 0 ||
    (organisation && !uuidPattern.test(organisation))
  )
    redirect(base + "?notice=invalid");
  let rounds: unknown;
  try {
    rounds = JSON.parse(String(form.get("roadmap") ?? "[]"));
  } catch {
    redirect(base + "?notice=invalid");
  }
  if (!Array.isArray(rounds)) redirect(base + "?notice=invalid");
  const { data, error } = await client.rpc("create_tournament_plan", {
    target_org: organisation || null,
    event_name: name,
    starts_on: String(form.get("date") ?? ""),
    ends: String(form.get("end") ?? "") || null,
    slots,
    points,
    multiplier,
    rounds,
  });
  if (error || typeof data !== "string" || !uuidPattern.test(data))
    redirect(base + "?notice=failed");
  redirect(`${base}/${data}`);
}

export async function uploadTournamentLogo(id: string, form: FormData) {
  const { client } = await requireSession();
  const path = `${base}/${id}`;
  const image = form.get("logo");
  if (
    !(image instanceof File) ||
    !image.size ||
    image.size > 2097152 ||
    !["image/png", "image/jpeg", "image/webp"].includes(image.type)
  )
    redirect(path + "?notice=invalid");
  const object = `${id}/branding/${crypto.randomUUID()}`;
  const upload = await client.storage
    .from("event-branding")
    .upload(object, image, { contentType: image.type });
  if (upload.error) redirect(path + "?notice=failed");
  const { error } = await client.rpc("set_event_logo", {
    target: id,
    object_path: object,
  });
  redirect(path + "?notice=" + (error ? "failed" : "saved"));
}

export async function tournamentAction(
  id: string,
  operation: string,
  form: FormData,
) {
  const { client } = await requireSession();
  const path = `${base}/${id}`;
  const str = (key: string) => String(form.get(key) ?? "").trim();
  const num = (key: string) => integer(form.get(key));
  let request: { fn: string; args: Record<string, unknown> };
  switch (operation) {
    case "round":
      request = {
        fn: "add_tournament_round",
        args: {
          round_name: str("name"),
          group_count: num("groups"),
          group_size: num("capacity"),
          matches: num("matches"),
          advancing: num("qualifiers"),
        },
      };
      break;
    case "group":
      request = {
        fn: "configure_tournament_group",
        args: {
          group_key: str("group"),
          group_name: str("name"),
          group_size: num("capacity"),
          matches: num("matches"),
          advancing: num("qualifiers"),
        },
      };
      break;
    case "route":
      request = {
        fn: "set_advancement_route",
        args: {
          source_group: str("source"),
          destination_group: str("destination"),
          seats_per_route: num("seats"),
          sequence: num("sequence"),
        },
      };
      break;
    case "publish":
      request = { fn: "publish_tournament", args: {} };
      break;
    case "register": {
      const names = str("teams")
        .split(/\r?\n/)
        .map((name) => name.trim())
        .filter(Boolean);
      if (
        !names.length ||
        names.some((name) => name.length > 80) ||
        new Set(names.map((name) => name.toLowerCase())).size !== names.length
      )
        redirect(path + "?notice=invalid");
      request = {
        fn: "register_tournament_teams",
        args: { team_names: names },
      };
      break;
    }
    case "allocate":
      request = { fn: "allocate_tournament_groups", args: {} };
      break;
    case "slot":
      request = {
        fn: "change_tournament_slot",
        args: {
          group_key: str("group"),
          slot_no: num("slot"),
          team_key: str("team"),
        },
      };
      break;
    case "direct":
    case "team": {
      if (
        !payments.includes(str("payment")) ||
        !str("name") ||
        str("name").length > 80
      )
        redirect(path + "?notice=invalid");
      request =
        operation === "direct"
          ? {
              fn: "add_direct_entry",
              args: {
                group_key: str("group"),
                slot_no: num("slot"),
                team_name: str("name"),
                payment: str("payment"),
              },
            }
          : {
              fn: "edit_tournament_team",
              args: {
                team_key: str("team"),
                team_name: str("name"),
                payment: str("payment"),
              },
            };
      break;
    }
    default:
      redirect(path + "?notice=invalid");
  }
  const teamOperation = [
    "register",
    "allocate",
    "slot",
    "direct",
    "team",
  ].includes(operation);
  const { error } = await client.rpc(request.fn, {
    target: id,
    ...request.args,
  });
  redirect(
    path +
      "?notice=" +
      (error ? "failed" : "saved") +
      (teamOperation ? "&view=teams" : "") +
      (error?.code === "P0001"
        ? "&detail=" + encodeURIComponent(error.message)
        : ""),
  );
}
