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
      proposal.players.length < 1 ||
      proposal.players.length > 4 ||
      selected.length < 1 ||
      selected.length > 4 ||
      proposal.players.length !== selected.length ||
      new Set(selected).size !== selected.length ||
      new Set(ids).size !== ids.length ||
      selected.some((id) => !ids.includes(id)) ||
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
  activeLineups: Record<string, string[]> = Object.fromEntries(
    teams.map((team) => [
      team.id,
      roster.filter((player) => player.teamId === team.id).map((player) => player.id),
    ]),
  ),
  confirmedLineups: Record<string, boolean> = Object.fromEntries(
    teams.map((team) => [team.id, true]),
  ),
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
    const selected = activeLineups[r.team] ?? [];
    const assigned = r.players.map((id, index) => ({ id, kills: r.kills[index] ?? "" }));
    const used = assigned.filter((item) => item.id);
    if (
      !team ||
      !confirmedLineups[r.team] ||
      !r.reason.trim() ||
      !Number.isInteger(r.rank) ||
      r.rank < 1 ||
      r.rank > 12 ||
      selected.length < 1 ||
      selected.length > 4 ||
      r.players.length !== r.kills.length ||
      r.players.length > 4 ||
      r.kills.length > 4 ||
      used.length !== selected.length ||
      new Set(used.map((item) => item.id)).size !== selected.length ||
      used.some((item) => !selected.includes(item.id)) ||
      selected.some((id) => !used.some((item) => item.id === id)) ||
      assigned.some(
        (item) =>
          (!item.id && !!item.kills) ||
          (item.id && !/^\d{1,2}$/.test(item.kills)),
      ) ||
      used.some((item) =>
        !roster.some((p) => p.id === item.id && p.teamId === r.team),
      ) ||
      selected.some((id) =>
        !roster.some((p) => p.id === id && p.teamId === r.team),
      ) ||
      proposed.some(
        (other) =>
          other !== r &&
          (other.team === r.team ||
            other.rank === r.rank ||
            used.some((item) => other.players.includes(item.id))),
      )
    )
      return [];
    const kills = used.reduce((sum, item) => sum + Number(item.kills), 0);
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
