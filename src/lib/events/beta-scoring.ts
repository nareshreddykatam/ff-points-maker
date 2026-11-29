import type { mergeScreenGroups } from "./layout-evidence";
import type { Candidate, Proposal } from "./recognition";

export type BetaDraftEdit = {
  team: string;
  rank: number;
  players: string[];
  kills: string[];
  reason: string;
};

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

export function buildAutomaticBetaDraft(
  proposals: Proposal[],
  activeLineups: Record<string, string[]>,
): Record<number, BetaDraftEdit> {
  const candidates = proposals.flatMap((proposal) => {
    const rank = proposal.placement;
    const selected = activeLineups[proposal.teamId] ?? [];
    const ids = proposal.players.map((entry) => entry.player.id);
    if (
      rank === null ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      rank > 12 ||
      proposal.players.length !== 4 ||
      selected.length !== 4 ||
      new Set(selected).size !== 4 ||
      new Set(ids).size !== 4 ||
      ids.some((id) => !selected.includes(id)) ||
      proposal.players.some(
        (entry) =>
          entry.uncertain ||
          entry.confidence < 80 ||
          entry.kills === null ||
          !Number.isSafeInteger(entry.kills) ||
          entry.kills < 0 ||
          (entry.killConfidence ?? 0) < 80,
      )
    )
      return [];
    return [
      {
        rank,
        edit: {
          team: proposal.teamId,
          rank,
          players: ids,
          kills: proposal.players.map((entry) => String(entry.kills)),
          reason:
            "Auto-assembled from unique roster identities and row evidence; verify against the screenshot.",
        },
      },
    ];
  });
  return Object.fromEntries(
    candidates
      .filter(({ edit }, index) =>
        candidates.every(
          (other, otherIndex) =>
            index === otherIndex ||
            (edit.team !== other.edit.team &&
              edit.rank !== other.edit.rank &&
              !edit.players.some((id) => other.edit.players.includes(id))),
        ),
      )
      .map(({ rank, edit }) => [rank, edit]),
  );
}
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
