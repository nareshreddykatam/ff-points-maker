export type PlayerSlot = { id?: string; name: string; kills: number };
export type LineupRow = {
  team_id: string;
  slot: number;
  player_id: string;
  player_name: string;
  kills?: number;
};
export type TeamEntry = {
  id: string;
  name: string;
  selected: boolean;
  placement: number | null;
  kills: number | null;
  logo?: string;
};
export type MatchEntry = {
  team_id: string;
  placement: number;
  kills: number | null;
  players: (PlayerSlot & { slot: number })[] | null;
};

export function lineupForTeam(
  id: string,
  current: LineupRow[],
  defaults: LineupRow[],
) {
  return Array.from({ length: 6 }, (_, i): PlayerSlot => {
    const saved = current.find(
      (row) => row.team_id === id && row.slot === i + 1,
    );
    const remembered = defaults.find(
      (row) => row.team_id === id && row.slot === i + 1,
    );
    const entry = saved ?? remembered;
    return {
      id: entry?.player_id,
      name: entry?.player_name ?? "",
      kills: saved?.kills ?? 0,
    };
  });
}
