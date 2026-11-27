"use server";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { validateRosters, type RosterTeam } from "@/lib/events/roster-import";

export async function saveRosters(org: string | null, teams: RosterTeam[]) {
  const { client } = await requireSession();
  if (org && !uuidPattern.test(org)) return { error: "Choose a workspace." };
  const invalid = validateRosters(teams);
  if (invalid) return { error: invalid };
  const { data, error } = await client.rpc("save_registered_rosters", {
    org,
    teams,
  });
  return error
    ? {
        error:
          error.code === "P0001"
            ? error.message
            : "Could not save rosters in this workspace.",
      }
    : { count: Number(data) };
}

export async function linkRoster(team: string, roster: string) {
  const { client } = await requireSession();
  if (!uuidPattern.test(team) || !uuidPattern.test(roster))
    return { error: "Choose a registered roster." };
  const { error } = await client.rpc("link_registered_team", {
    target: team,
    roster,
  });
  return error
    ? {
        error:
          error.code === "P0001"
            ? error.message
            : error.code === "23505"
              ? "This roster or an overlapping player is already registered in this event."
              : "You cannot link this roster to the event.",
      }
    : {};
}

export async function moveRosterPlayer(team: string, player: string) {
  const { client } = await requireSession();
  if (!uuidPattern.test(team) || !uuidPattern.test(player))
    return { error: "Choose a player and destination team." };
  const { error } = await client.rpc("move_registered_player", {
    target: team,
    player,
  });
  return error
    ? {
        error:
          error.code === "P0001"
            ? error.message
            : "You cannot move this player.",
      }
    : {};
}

export async function addRosterToGroup(group: string, roster: string) {
  const { client } = await requireSession();
  if (!uuidPattern.test(group) || !uuidPattern.test(roster))
    return { error: "Choose a registered roster." };
  const { error } = await client.rpc("add_registered_team_to_group", {
    target_group: group,
    roster,
  });
  return error
    ? {
        error:
          error.code === "P0001"
            ? error.message
            : error.code === "23505"
              ? "The team or one of its players is already in this event."
              : "Could not add this roster.",
      }
    : {};
}
