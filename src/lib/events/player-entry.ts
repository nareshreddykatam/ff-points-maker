export type PlayerSlot = { id?: string; name: string; kills: number };
export type LineupRow = {
  team_id: string;
  slot: number;
  player_id: string;
  player_name: string;
  kills?: number;
};
export type TeamEntry = {
  slot?: number | null;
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

export function matchTeamOrder<T extends Pick<TeamEntry, "name" | "slot">>(
  teams: readonly T[],
) {
  return [...teams].sort((a, b) => (a.slot ?? Infinity) - (b.slot ?? Infinity));
}

export function matchesTeamSearch(
  team: Pick<TeamEntry, "name" | "slot">,
  query: string,
) {
  const term = query.trim().toLowerCase();
  const slot = /^(?:slot\s*)?(\d+)$/.exec(term);
  return slot
    ? team.slot === Number(slot[1]) || team.name.toLowerCase().includes(term)
    : team.name.toLowerCase().includes(term);
}

export function matchSubmissionBlocker({
  complete,
  uploading,
  reason,
  requiresEvidence,
  hasScreenshot,
  hasPlayerBreakdowns,
}: {
  complete: boolean;
  uploading: boolean;
  reason: string;
  requiresEvidence: boolean;
  hasScreenshot: boolean;
  hasPlayerBreakdowns: boolean;
}) {
  if (!complete) return "Save every participating team before submitting.";
  if (uploading) return "Wait for screenshot upload to finish.";
  if (reason.trim().length < 8 || reason.trim().length > 500)
    return "Enter a verification reason of 8 to 500 characters.";
  if (requiresEvidence && !hasScreenshot)
    return "This match requires an original screenshot before submission.";
  if (requiresEvidence && !hasPlayerBreakdowns)
    return "This match requires individual kills for every participating team.";
  return null;
}
