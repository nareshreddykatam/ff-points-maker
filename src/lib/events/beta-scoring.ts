import type { mergeScreenGroups } from "./layout-evidence";
import type { Candidate } from "./recognition";

type Edit = {
  team: string;
  rank: number;
  players: string[];
  kills: string[];
  reason: string;
};
type Team = { id: string; name: string };
type Row = {
  id: string;
  name: string;
  kills: number;
  booyahs: number;
  placementPoints: number;
  killPoints: number;
  total: number;
};
export function compareBetaRows(a: Row, b: Row) {
  return (
    b.total - a.total ||
    b.kills - a.kills ||
    b.booyahs - a.booyahs ||
    b.placementPoints - a.placementPoints ||
    (a.name.toLowerCase() < b.name.toLowerCase()
      ? -1
      : a.name.toLowerCase() > b.name.toLowerCase()
        ? 1
        : 0)
  );
}
export function scoreBetaDraft(
  edits: Record<number, Edit>,
  groups: ReturnType<typeof mergeScreenGroups>,
  roster: Candidate[],
  teams: Team[],
  points: number[],
  multiplier: number,
): Row[] {
  if (
    points.length !== 12 ||
    points.some((p) => !Number.isFinite(p)) ||
    !Number.isFinite(multiplier) ||
    multiplier < 0
  )
    return [];
  const proposed = groups.flatMap(({ number }) =>
    edits[number] ? [edits[number]] : [],
  );
  return proposed.flatMap((r) => {
    const team = teams.find((t) => t.id === r.team);
    if (
      !team ||
      !r.reason.trim() ||
      !Number.isInteger(r.rank) ||
      r.rank < 1 ||
      r.rank > 12 ||
      r.players.length !== 4 ||
      new Set(r.players).size !== 4 ||
      r.players.some(
        (id) => !roster.some((p) => p.id === id && p.teamId === r.team),
      ) ||
      r.kills.length !== 4 ||
      r.kills.some((k) => !/^\d{1,2}$/.test(k)) ||
      proposed.some(
        (other) =>
          other !== r &&
          (other.team === r.team ||
            other.rank === r.rank ||
            r.players.some((id) => other.players.includes(id))),
      )
    )
      return [];
    const kills = r.kills.reduce((sum, k) => sum + Number(k), 0);
    const placementPoints = points[r.rank - 1],
      killPoints = kills * multiplier;
    return [
      {
        id: team.id,
        name: team.name,
        kills,
        booyahs: Number(r.rank === 1),
        placementPoints,
        killPoints,
        total: placementPoints + killPoints,
      },
    ];
  });
}
