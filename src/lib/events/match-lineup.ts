import type { Candidate } from "./recognition.ts";

export type SavedMatchPlayer = {
  team_id: string;
  player_id: string;
  slot: number;
};

export function initialLineupConfirmation(
  teams: { id: string }[],
  roster: Candidate[],
  saved: SavedMatchPlayer[] = [],
) {
  return Object.fromEntries(
    teams.map((team) => {
      const ids = saved
        .filter((player) => player.team_id === team.id)
        .map((player) => player.player_id);
      const available = new Set(
        roster
          .filter((player) => player.teamId === team.id)
          .map((player) => player.id),
      );
      return [
        team.id,
        ids.length >= 1 &&
          ids.length <= 4 &&
          new Set(ids).size === ids.length &&
          ids.every((id) => available.has(id)),
      ];
    }),
  ) as Record<string, boolean>;
}

export function initialMatchLineups(
  teams: { id: string }[],
  roster: Candidate[],
  saved: SavedMatchPlayer[] = [],
) {
  return Object.fromEntries(
    teams.map((team) => {
      const available = roster
        .filter((player) => player.teamId === team.id)
        .sort((a, b) => a.slot - b.slot);
      const savedIds = saved
        .filter((player) => player.team_id === team.id)
        .sort((a, b) => a.slot - b.slot)
        .map((player) => player.player_id);
      const savedIsValid =
        savedIds.length >= 1 &&
        savedIds.length <= 4 &&
        new Set(savedIds).size === savedIds.length &&
        savedIds.every((id) => available.some((player) => player.id === id));
      const starters = available.filter((player) => !player.substitute);
      return [
        team.id,
        savedIsValid
          ? savedIds
          : starters.length > 0
            ? starters.slice(0, 4).map((player) => player.id)
            : [],
      ];
    }),
  ) as Record<string, string[]>;
}

export function restoreMatchLineups(
  teams: { id: string }[],
  roster: Candidate[],
  saved: unknown,
  previous: SavedMatchPlayer[] = [],
) {
  const result = initialMatchLineups(teams, roster, previous);
  if (!saved || typeof saved !== "object" || Array.isArray(saved))
    return result;
  for (const team of teams) {
    const value = (saved as Record<string, unknown>)[team.id];
    const available = new Set(
      roster
        .filter((player) => player.teamId === team.id)
        .map((player) => player.id),
    );
    if (
      Array.isArray(value) &&
      value.length <= 4 &&
      value.every((id) => typeof id === "string" && available.has(id)) &&
      new Set(value).size === value.length
    )
      result[team.id] = value;
  }
  return result;
}

export function changeMatchLineup(
  selected: Record<string, string[]>,
  teamId: string,
  playerId: string,
  checked: boolean,
  roster: Candidate[],
): Record<string, string[]> | null {
  const team = roster.filter((player) => player.teamId === teamId);
  if (!team.some((player) => player.id === playerId)) return null;
  const current = selected[teamId] ?? [];
  if (checked && current.includes(playerId)) return selected;
  if (!checked && !current.includes(playerId)) return selected;
  if (checked && current.length >= 4) return null;
  const next = checked
    ? [...current, playerId]
    : current.filter((id) => id !== playerId);
  if (
    new Set(next).size !== next.length ||
    next.some((id) => !team.some((p) => p.id === id))
  )
    return null;
  return { ...selected, [teamId]: next };
}

export function validMatchLineup(
  selected: Record<string, string[]>,
  teamId: string,
) {
  const players = selected[teamId] ?? [];
  return (
    players.length >= 1 &&
    players.length <= 4 &&
    new Set(players).size === players.length
  );
}
