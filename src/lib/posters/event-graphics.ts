import type { PosterRow } from "@/components/poster-canvas";

export type RosterTeam = {
  id: string;
  name: string;
  player_tags?: string[];
};
export type RosterPlayer = {
  team_id: string;
  ign: string;
  slot: number;
  substitute: boolean;
};
export type AssignedSlot = { team_id: string; slot: number };
type Round = { id: string; name: string; ordinal: number };
type Group = {
  round_id: string;
  capacity: number;
  match_count: number;
  qualifiers: number;
};

export function teamPosterRoster(
  teams: RosterTeam[],
  players: RosterPlayer[],
): PosterRow[] {
  return teams.map((team) => ({
    rank: null,
    team_id: team.id,
    team_name: team.name,
    roster: players
      .filter((player) => player.team_id === team.id)
      .sort((first, second) => first.slot - second.slot)
      .map((player) => player.ign + (player.substitute ? " (Sub)" : "")),
    tags: team.player_tags ?? [],
  }));
}

export function scrimSlotPoster(
  teams: RosterTeam[],
  assigned: AssignedSlot[],
): PosterRow[] {
  const names = new Map(teams.map((team) => [team.id, team.name]));
  return assigned
    .toSorted((first, second) => first.slot - second.slot)
    .flatMap(({ team_id, slot }) => {
      const team_name = names.get(team_id);
      return team_name
        ? [{ rank: slot, slot_number: slot, team_id, team_name }]
        : [];
    });
}

export function roadmapPoster(rounds: Round[], groups: Group[]): PosterRow[] {
  return rounds
    .toSorted((first, second) => first.ordinal - second.ordinal)
    .map((round) => {
      const planned = groups.filter((group) => group.round_id === round.id);
      const count = planned.length;
      const capacity = planned.reduce((sum, group) => sum + group.capacity, 0);
      const matches = planned.reduce(
        (sum, group) => sum + group.match_count,
        0,
      );
      const qualifiers = planned.reduce(
        (sum, group) => sum + group.qualifiers,
        0,
      );
      return {
        rank: round.ordinal,
        team_id: round.id,
        team_name: round.name,
        context: count
          ? [
              count + (count === 1 ? " group" : " groups"),
              capacity + " slots",
              matches + " scheduled matches",
              qualifiers ? qualifiers + " qualification places" : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : "Groups to be allocated",
      };
    });
}
