"use server";

import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";

export async function confirmLobbyRoster(
  group: string,
  slot: number,
  team: string,
  names: string[],
) {
  if (
    !uuidPattern.test(group) ||
    !uuidPattern.test(team) ||
    !Number.isInteger(slot) ||
    slot < 1 ||
    slot > 12 ||
    !Array.isArray(names) ||
    names.length !== 6 ||
    names.some((name) => typeof name !== "string" || name.length > 80)
  )
    return { error: "Check the team slot and player names." };
  const players = names.flatMap((name, index) =>
    name.trim() ? [{ ign: name.trim(), substitute: index >= 4 }] : [],
  );
  if (!players.length) return { error: "Enter at least one confirmed player." };
  const { client } = await requireSession();
  const { error } = await client.rpc("confirm_lobby_roster", {
    target_group: group,
    slot_no: slot,
    expected_team: team,
    roster_players: players,
  });
  return error
    ? {
        error:
          error.code === "P0001"
            ? error.message
            : "Could not save this slot roster.",
      }
    : {};
}
