import { mergeScreenGroups, type ScreenRead } from "./layout-evidence.ts";
import {
  normalizeIgn,
  ocrForm,
  similarity,
  type Candidate,
  type Detection,
  type Proposal,
} from "./recognition.ts";

export function proposeScoreboard(
  screen: ScreenRead | ScreenRead[],
  roster: Candidate[],
) {
  const names = new Map<string, Candidate[]>();
  const exact = new Map<string, Candidate[]>();
  for (const player of roster) {
    for (const name of new Set(
      [player.ign, ...(player.aliases ?? [])].map((value) =>
        value.trim().normalize("NFC"),
      ),
    )) {
      exact.set(name, [...(exact.get(name) ?? []), player]);
    }
    for (const name of new Set(
      [player.ign, ...(player.aliases ?? [])].map(normalizeIgn).filter(Boolean),
    )) {
      names.set(name, [...(names.get(name) ?? []), player]);
    }
  }
  const lookup = (value: string) =>
    exact.get(value.trim().normalize("NFC")) ??
    names.get(normalizeIgn(value)) ??
    [];
  const potential: Proposal[] = [];
  const unmatched: string[] = [];
  for (const group of mergeScreenGroups(
    Array.isArray(screen) ? screen : [screen],
    "result",
  )) {
    const detected: Detection[] = [];
    const issues = new Set<string>();
    const anchors = new Set(
      group.players.flatMap(({ name }) => {
        const exact = name.value ? lookup(name.value.text) : undefined;
        return exact?.length === 1 ? [exact[0].teamId] : [];
      }),
    );
    const anchor = anchors.size === 1 ? [...anchors][0] : null;
    for (const row of group.players) {
      const variants = row.name.candidates.map((candidate) =>
        lookup(candidate.text),
      );
      const sameIdentity =
        variants.length > 1 &&
        variants[0].length === 1 &&
        variants.every(
          (matches) =>
            matches.length === 1 && matches[0].id === variants[0][0].id,
        );
      const value =
        row.name.value ?? (sameIdentity ? row.name.candidates[0] : undefined);
      if (!value) {
        if (row.name.status === "conflicting" || row.kills.status !== "missing")
          issues.add("A player row needs identity verification.");
        continue;
      }
      let matches = lookup(value.text);
      if (sameIdentity)
        issues.add("Confirm alternate transcriptions of a roster name.");
      const candidateText = ocrForm(value.text);
      let fuzzy = false;
      if (matches.length === 0 && anchor && candidateText.length >= 6) {
        const scored = roster
          .map((player) => ({
            player,
            score: Math.max(
              ...[player.ign, ...(player.aliases ?? [])].map((name) =>
                similarity(candidateText, ocrForm(name)),
              ),
            ),
          }))
          .sort((a, b) => b.score - a.score);
        const [best, runnerUp] = scored;
        if (
          best &&
          best.player.teamId === anchor &&
          best.score >= 0.82 &&
          best.score - (runnerUp?.score ?? 0) >= 0.11
        ) {
          matches = [best.player];
          fuzzy = true;
          issues.add("Confirm similar names against the original screenshot.");
        }
      }
      if (
        matches.length !== 1 ||
        detected.some(({ player }) => player.id === matches[0].id)
      ) {
        issues.add(
          "Verify unmatched or repeated player names against the original screenshot.",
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
        raw: value.text,
        kills,
        confidence: value.confidence,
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
