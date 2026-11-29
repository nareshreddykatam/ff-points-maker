import { mergeScreenGroups, type ScreenRead } from "./layout-evidence.ts";
import {
  normalizeIgn,
  similarity,
  type Candidate,
  type Detection,
  type Proposal,
} from "./recognition.ts";
import {
  compareNameShapes,
  maximumWeightAssignment,
} from "./visual-identity.ts";

export function proposeScoreboard(
  screen: ScreenRead | ScreenRead[],
  roster: Candidate[],
) {
  const names = new Map<string, Candidate[]>();
  const exact = new Map<string, Candidate[]>();
  for (const player of roster) {
    const playerNames = new Set([player.ign, ...(player.aliases ?? [])]);
    for (const name of playerNames) {
      const key = name.trim().normalize("NFC");
      exact.set(key, [...(exact.get(key) ?? []), player]);
    }
    for (const name of new Set(
      [...playerNames].map(normalizeIgn).filter(Boolean),
    ))
      names.set(name, [...(names.get(name) ?? []), player]);
  }
  const lookup = (value: string) =>
    exact.get(value.trim().normalize("NFC")) ??
    names.get(normalizeIgn(value)) ??
    [];
  const screens = Array.isArray(screen) ? screen : [screen];
  const resultGroups = mergeScreenGroups(screens, "result");
  const lobbyTemplates = new Map<string, number[][]>();
  for (const lobby of screens.filter((item) => item.kind === "lobby")) {
    for (const group of lobby.groups) {
      for (const row of group.rows) {
        const evidence = [row.name, ...(row.alternateNames ?? [])].filter(
          (item): item is NonNullable<typeof item> => !!item,
        );
        const identities = new Set(
          evidence.flatMap((item) => {
            const matches = lookup(item.text);
            return matches.length === 1 ? [matches[0].id] : [];
          }),
        );
        if (identities.size !== 1) continue;
        const signature = evidence.find((item) => item.visualSignature)
          ?.visualSignature;
        if (!signature) continue;
        const playerId = [...identities][0];
        lobbyTemplates.set(playerId, [
          ...(lobbyTemplates.get(playerId) ?? []),
          signature,
        ]);
      }
    }
  }

  const observations = resultGroups.flatMap((group) =>
    group.players.map((row, rowIndex) => ({
      groupNumber: group.number,
      rowIndex,
      row,
    })),
  );
  const anchors = new Map<number, string | null>();
  for (const group of resultGroups) {
    const groupTeams = new Set(
      group.players.flatMap(({ name }) =>
        name.candidates.flatMap((candidate) => {
          const matches = lookup(candidate.text);
          return matches.length === 1 ? [matches[0].teamId] : [];
        }),
      ),
    );
    anchors.set(group.number, groupTeams.size === 1 ? [...groupTeams][0] : null);
  }

  const candidateScores = observations.map(({ groupNumber, row }) =>
    roster.map((player) => {
      const anchor = anchors.get(groupNumber);
      if (anchor && player.teamId !== anchor) return { score: 0, text: 0, visual: 0, exact: false };
      const evidence = row.name.candidates;
      const exactMatches = evidence.flatMap((candidate) => lookup(candidate.text));
      const exact = exactMatches.some((match) => match.id === player.id);
      const text = Math.max(
        0,
        ...evidence.flatMap((candidate) =>
          [player.ign, ...(player.aliases ?? [])].map((name) =>
            similarity(normalizeIgn(candidate.text), normalizeIgn(name)),
          ),
        ),
      );
      const shapes = lobbyTemplates.get(player.id) ?? [];
      const visual = Math.max(
        0,
        ...evidence.flatMap((candidate) =>
          candidate.visualSignature
            ? shapes.map((shape) =>
                compareNameShapes(candidate.visualSignature!, shape),
              )
            : [],
        ),
      );
      const score = exact
        ? 1.2
        : visual && text
          ? 0.55 * visual + 0.45 * text
          : visual || text;
      return { score, text, visual, exact };
    }),
  );
  const assignments = maximumWeightAssignment(
    candidateScores.map((row) => [
      ...row.map((item) => item.score),
      ...Array<number>(observations.length).fill(0),
    ]),
  );
  const identities = new Map<number, {
    player: Candidate;
    method: "ocr-exact" | "ocr-alias" | "ocr-similar" | "visual" | "hybrid";
    score: number;
    margin: number;
    visual: number;
    text: number;
  }>();
  for (const [index, column] of assignments.entries()) {
    if (column < 0 || column >= roster.length) continue;
    const player = roster[column];
    const score = candidateScores[index][column];
    const ranked = [...candidateScores[index]].sort(
      (a, b) => b.score - a.score,
    );
    const margin = score.score - (ranked.find((item) => item !== score)?.score ?? 0);
    const direct = score.exact && lookup(
      observations[index].row.name.candidates.find((candidate) =>
        lookup(candidate.text).some((match) => match.id === player.id),
      )?.text ?? "",
    ).length === 1;
    const method = direct
      ? observations[index].row.name.candidates.some((candidate) =>
          normalizeIgn(candidate.text) !== normalizeIgn(player.ign) &&
          (player.aliases ?? []).some((alias) => normalizeIgn(alias) === normalizeIgn(candidate.text)),
        )
        ? "ocr-alias"
        : "ocr-exact"
      : score.visual >= 0.8 && score.text >= 0.6
        ? "hybrid"
        : score.visual >= 0.8
          ? "visual"
          : "ocr-similar";
    const allowed = direct || (
      method === "visual"
        ? score.score >= 0.92 && margin >= 0.16
        : method === "hybrid"
          ? score.score >= 0.84 && margin >= 0.12
          : score.text >= 0.82 && margin >= 0.11 && !!anchors.get(observations[index].groupNumber)
    );
    if (allowed)
      identities.set(index, {
        player,
        method,
        score: score.score,
        margin,
        visual: score.visual,
        text: score.text,
      });
  }

  const potential: Proposal[] = [];
  const unmatched: string[] = [];

  for (const group of resultGroups) {
    const issues = new Set<string>();
    const detected: Detection[] = [];
    for (const [index, row] of group.players.entries()) {
      const observationIndex = observations.findIndex(
        (item) => item.groupNumber === group.number && item.rowIndex === index,
      );
      const identity = identities.get(observationIndex);
      const variants = row.name.candidates.map((candidate) => lookup(candidate.text));
      const sameIdentity = variants.length > 1 && variants[0].length === 1 &&
        variants.every((matches) => matches.length === 1 && matches[0].id === variants[0][0].id);
      const value = row.name.value ?? (identity && row.name.candidates.length
        ? [...row.name.candidates].sort((a, b) => b.confidence - a.confidence)[0]
        : sameIdentity ? row.name.candidates[0] : undefined);
      if (!value) {
        if (row.name.status === "conflicting" || row.kills.status !== "missing")
          issues.add("A player row needs identity verification.");
        continue;
      }
      if (sameIdentity)
        issues.add("Confirm alternate transcriptions of a roster name.");
      const matches = identity ? [identity.player] : [];
      const fuzzy = !!identity && identity.method !== "ocr-exact" && identity.method !== "ocr-alias";
      if (identity?.method === "visual" || identity?.method === "hybrid")
        issues.add("Confirm visual player-template match against the original screenshot.");
      else if (fuzzy)
        issues.add("Confirm similar names against the original screenshot.");
      if (
        matches.length !== 1 ||
        detected.some(({ player }) => player.id === matches[0].id)
      ) {
        issues.add(
          "Verify unmatched, ambiguous or repeated player names against the screenshot.",
        );
        unmatched.push(value.text);
        continue;
      }
      const [x, y, w, h] = value.box;
      const score = row.kills.value?.text;
      const kills =
        score !== undefined && /^\d{1,2}$/.test(score) ? Number(score) : null;
      if (kills === null)
        issues.add("Check missing or conflicting elimination counts.");
      const killEvidence = row.kills.value ?? row.kills.candidates[0];
      const killBox = killEvidence?.box;
      detected.push({
        player: matches[0],
        groupNumber: group.number,
        rowIndex: index,
        raw: value.text,
        kills,
        confidence: value.confidence,
        killConfidence: row.kills.value?.confidence,
        identityMethod: identity?.method,
        identityScore: identity?.score,
        identityMargin: identity?.margin,
        visualScore: identity?.visual,
        textScore: identity?.text,
        region: { x0: x, y0: y, x1: x + w, y1: y + h },
        nameSource: value.sourceIndex,
        killSource: killEvidence?.sourceIndex,
        killRegion: killBox && {
          x0: killBox[0],
          y0: killBox[1],
          x1: killBox[0] + killBox[2],
          y1: killBox[1] + killBox[3],
        },
        uncertain: sameIdentity || fuzzy || kills === null,
      });
    }
    const teams = new Set(detected.map(({ player }) => player.teamId));
    if (teams.size !== 1 || detected.length < 2) {
      if (detected.length)
        unmatched.push(
          "Placement " +
            group.number +
            " has insufficient consistent team evidence.",
        );
      continue;
    }
    potential.push({
      teamId: detected[0].player.teamId,
      teamName: detected[0].player.teamName,
      players: detected,
      placement: group.number,
      confidence: Math.min(...detected.map((player) => player.confidence)),
      issues: [...issues],
    });
  }

  const teams = potential.filter((team) => {
    const duplicate = potential.some(
      (other) => other !== team && other.teamId === team.teamId,
    );
    if (duplicate)
      unmatched.push(
        "Verify duplicate placement candidates for " + team.teamName + ".",
      );
    return !duplicate;
  });
  return {
    layout: "Free Fire esports scoreboard",
    teams,
    unmatched,
    teamHints: [] as string[],
  };
}
