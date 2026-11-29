import type { mergeScreenGroups } from "./layout-evidence";
import type { Candidate, Proposal } from "./recognition";

export type ProvisionalBlocker =
  | "missing placement"
  | "unresolved team identity"
  | "missing or uncertain player identity"
  | "missing kill value"
  | "conflicting kill values"
  | "active lineup unconfirmed"
  | "duplicate assignment"
  | "confidence gate";

export type ProvisionalGroupResult = {
  placement: number;
  teamId: string | null;
  teamName: string | null;
  observedRows: number;
  identifiedPlayers: { playerId: string; rowIndex: number; kills: number }[];
  pendingAttributionRows: number[];
  blockers: ProvisionalBlocker[];
  warnings: ProvisionalBlocker[];
  scoreEligible: boolean;
  provisional: {
    status: "provisional-team-score";
    verified: false;
    placement: number;
    kills: number;
    placementPoints: number;
    killPoints: number;
    total: number;
    playerAttribution: "complete" | "pending";
    activePlayerCount: number;
    lineupEvidence:
      | "organiser-confirmed"
      | "starting-roster-reused"
      | "registered-substitutes-inferred"
      | "short-lineup-inferred"
      | "partial-identity-evidence"
      | "controlled-test-confirmation";
  } | null;
};

type Group = ReturnType<typeof mergeScreenGroups>[number];
type Team = { id: string; name: string };

function rowHasEvidence(row: Group["players"][number]) {
  return row.name.candidates.length > 0 || row.kills.candidates.length > 0;
}

function identitySupportsTeam(proposal: Proposal) {
  return proposal.players.filter(
    (entry) =>
      (entry.identityMethod === "ocr-exact" ||
        entry.identityMethod === "ocr-alias") &&
      entry.confidence >= 80 &&
      entry.identityScore !== undefined &&
      entry.identityScore >= 0.99,
  );
}

function sameSet(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    new Set(left).size === left.length &&
    left.every((value) => right.includes(value))
  );
}

/**
 * Produces the provisional score and its blockers from one validation pass.
 * This function never marks a result verified or publishable.
 */
export function evaluateProvisionalGroups(
  groups: Group[],
  proposals: Proposal[],
  roster: Candidate[],
  teams: Team[],
  points: number[],
  multiplier: number,
  confirmedLineups: Record<string, boolean> = {},
): ProvisionalGroupResult[] {
  const validScoring =
    points.length === 12 &&
    points.every(Number.isFinite) &&
    Number.isFinite(multiplier) &&
    multiplier >= 0;
  const preliminary = groups.map((group) => {
    const blockers = new Set<ProvisionalBlocker>();
    const observedRows = group.players
      .map((row, rowIndex) => ({ row, rowIndex }))
      .filter(({ row }) => rowHasEvidence(row));
    const groupProposals = proposals.filter(
      (proposal) => proposal.placement === group.number,
    );
    if (!Number.isInteger(group.number) || group.number < 1 || group.number > 12)
      blockers.add("missing placement");

    const candidates = groupProposals.flatMap((proposal) => {
      const supporters = identitySupportsTeam(proposal);
      const distinct = new Set(supporters.map((entry) => entry.player.id));
      return distinct.size >= 2
        ? [{ proposal, supporters }]
        : [];
    });
    const candidateTeams = new Set(candidates.map(({ proposal }) => proposal.teamId));
    const assignedTeamId = candidateTeams.size === 1 ? [...candidateTeams][0] : null;
    const assignedTeam = assignedTeamId
      ? teams.find((team) => team.id === assignedTeamId)
      : undefined;
    if (!assignedTeam) blockers.add("unresolved team identity");
    if (candidateTeams.size > 1) blockers.add("duplicate assignment");

    const exactPlayers = new Map<number, Candidate>();
    const assignedIds = new Set<string>();
    const rowsWithValues: { rowIndex: number; kills: number }[] = [];
    const pendingAttributionRows: number[] = [];
    for (const { row, rowIndex } of observedRows) {
      const matches = groupProposals.flatMap((proposal) =>
        proposal.players
          .filter((entry) => entry.rowIndex === rowIndex)
          .map((entry) => ({ proposal, entry })),
      );
      const uniqueExact = matches.filter(
        ({ entry }) =>
          (entry.identityMethod === "ocr-exact" ||
            entry.identityMethod === "ocr-alias") &&
          entry.confidence >= 80 &&
          entry.identityScore !== undefined &&
          entry.identityScore >= 0.99,
      );
      const exactIds = new Set(uniqueExact.map(({ entry }) => entry.player.id));
      if (uniqueExact.length === 1 && exactIds.size === 1) {
        const { proposal, entry } = uniqueExact[0];
        if (assignedTeamId === proposal.teamId) {
          if (assignedIds.has(entry.player.id)) blockers.add("duplicate assignment");
          assignedIds.add(entry.player.id);
          exactPlayers.set(rowIndex, entry.player);
        }
      }

      if (!row.name.candidates.length || !exactPlayers.has(rowIndex)) {
        blockers.add("missing or uncertain player identity");
        pendingAttributionRows.push(rowIndex);
      }
      if (row.name.candidates.length > 1 && !exactPlayers.has(rowIndex))
        blockers.add("missing or uncertain player identity");

      if (row.kills.candidates.length === 0) {
        blockers.add("missing kill value");
        continue;
      }
      if (row.kills.candidates.length > 1) {
        blockers.add("conflicting kill values");
        continue;
      }
      const kill = row.kills.candidates[0];
      if (!/^\d{1,2}$/.test(kill.text) || kill.confidence < 80) {
        blockers.add("confidence gate");
        continue;
      }
      rowsWithValues.push({ rowIndex, kills: Number(kill.text) });
    }

    const assignedPlayers = [...exactPlayers.entries()].map(([rowIndex, player]) => {
      const kill = rowsWithValues.find((row) => row.rowIndex === rowIndex);
      return kill ? { playerId: player.id, rowIndex, kills: kill.kills } : null;
    }).filter((row): row is { playerId: string; rowIndex: number; kills: number } => row !== null);

    const supports = candidates.find(
      ({ proposal }) => proposal.teamId === assignedTeamId,
    );
    const lineupIds = assignedPlayers.map((row) => row.playerId);
    const teamRoster = roster.filter((player) => player.teamId === assignedTeamId);
    const starters = teamRoster
      .filter((player) => !player.substitute)
      .map((player) => player.id);
    const allRowsIdentified =
      observedRows.length > 0 &&
      assignedPlayers.length === observedRows.length &&
      new Set(lineupIds).size === lineupIds.length;
    const explicitlyConfirmed =
      !!assignedTeamId && !!confirmedLineups[assignedTeamId];
    let lineupEvidence: NonNullable<ProvisionalGroupResult["provisional"]>["lineupEvidence"] =
      "partial-identity-evidence";
    if (explicitlyConfirmed) lineupEvidence = "organiser-confirmed";
    else if (allRowsIdentified && sameSet(lineupIds, starters))
      lineupEvidence = "starting-roster-reused";
    else if (
      allRowsIdentified &&
      lineupIds.some((id) => teamRoster.find((player) => player.id === id)?.substitute)
    )
      lineupEvidence = "registered-substitutes-inferred";
    else if (allRowsIdentified && observedRows.length < 4)
      lineupEvidence = "short-lineup-inferred";
    if (!explicitlyConfirmed && lineupEvidence === "partial-identity-evidence") {
      if (observedRows.length < 4) blockers.add("active lineup unconfirmed");
    }

    const scoredGroupConflict =
      groupProposals.some((proposal) =>
        proposal.players.some((entry) => entry.player.teamId !== assignedTeamId),
      );
    if (scoredGroupConflict) blockers.add("duplicate assignment");

    const scoreEligible =
      validScoring &&
      !!assignedTeam &&
      candidates.length === 1 &&
      observedRows.length >= 1 &&
      observedRows.length <= 4 &&
      rowsWithValues.length === observedRows.length &&
      !blockers.has("missing placement") &&
      !blockers.has("unresolved team identity") &&
      !blockers.has("conflicting kill values") &&
      !blockers.has("missing kill value") &&
      !blockers.has("confidence gate") &&
      !blockers.has("active lineup unconfirmed") &&
      !blockers.has("duplicate assignment");

    const warnings: ProvisionalBlocker[] = [];
    if (blockers.has("missing or uncertain player identity"))
      warnings.push("missing or uncertain player identity");
    if (
      !explicitlyConfirmed &&
      lineupEvidence === "partial-identity-evidence" &&
      observedRows.length === 4
    )
      warnings.push("active lineup unconfirmed");
    const blockingConditions = [...blockers].filter(
      (blocker) => blocker !== "missing or uncertain player identity",
    );

    return {
      placement: group.number,
      teamId: assignedTeam?.id ?? null,
      teamName: assignedTeam?.name ?? null,
      observedRows: observedRows.length,
      identifiedPlayers: assignedPlayers,
      pendingAttributionRows,
      blockers: blockingConditions,
      warnings,
      scoreEligible,
      rowsWithValues,
      lineupEvidence,
      teamIdentityEvidence: supports?.supporters.length ?? 0,
    };
  });

  const teamPlacements = new Map<string, number[]>();
  for (const result of preliminary)
    if (result.teamId)
      teamPlacements.set(result.teamId, [
        ...(teamPlacements.get(result.teamId) ?? []),
        result.placement,
      ]);
  const allAssignments = new Map<string, number[]>();
  for (const result of preliminary)
    for (const player of result.identifiedPlayers)
      allAssignments.set(player.playerId, [
        ...(allAssignments.get(player.playerId) ?? []),
        result.placement,
      ]);

  return preliminary.map((result) => {
    const blockers = new Set(result.blockers);
    if ((teamPlacements.get(result.teamId ?? "")?.length ?? 0) > 1)
      blockers.add("duplicate assignment");
    if (result.identifiedPlayers.some((player) => (allAssignments.get(player.playerId)?.length ?? 0) > 1))
      blockers.add("duplicate assignment");
    const scoreEligible =
      result.scoreEligible && !blockers.has("duplicate assignment");
    const kills = result.rowsWithValues.reduce((sum, row) => sum + row.kills, 0);
    const placementPoints = points[result.placement - 1];
    const provisional = scoreEligible
      ? {
          status: "provisional-team-score" as const,
          verified: false as const,
          placement: result.placement,
          kills,
          placementPoints,
          killPoints: kills * multiplier,
          total: placementPoints + kills * multiplier,
          playerAttribution:
            result.pendingAttributionRows.length === 0 ? ("complete" as const) : ("pending" as const),
          activePlayerCount: result.observedRows,
          lineupEvidence: result.lineupEvidence,
        }
      : null;
    return {
      placement: result.placement,
      teamId: result.teamId,
      teamName: result.teamName,
      observedRows: result.observedRows,
      identifiedPlayers: result.identifiedPlayers,
      pendingAttributionRows: result.pendingAttributionRows,
      blockers: [...blockers],
      warnings: result.warnings,
      scoreEligible,
      provisional,
    };
  });
}
