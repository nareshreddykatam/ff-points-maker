import { mergeScreenGroups, type ScreenRead } from "./layout-evidence.ts";
import {
  normalizeIgn,
  type Candidate,
  type Detection,
  type Proposal,
} from "./recognition.ts";
import {
  resolveRegisteredIdentities,
  suggestPlayerIdentities,
} from "./player-identity.ts";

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
  const potential: Proposal[] = [];
  const unmatched: string[] = [];

  for (const group of mergeScreenGroups(
    Array.isArray(screen) ? screen : [screen],
    "result",
  )) {
    const issues = new Set<string>();
    const values = group.players.map(({ name }) => {
      const variants = name.candidates.map((candidate) =>
        lookup(candidate.text),
      );
      const sameIdentity =
        variants.length > 1 &&
        variants[0].length === 1 &&
        variants.every(
          (matches) =>
            matches.length === 1 && matches[0].id === variants[0][0].id,
        );
      return {
        value: name.value ?? (sameIdentity ? name.candidates[0] : undefined),
        sameIdentity,
      };
    });
    const anchors = new Set(
      values.flatMap(({ value }) => {
        const matches = value ? lookup(value.text) : [];
        return matches.length === 1 ? [matches[0].teamId] : [];
      }),
    );
    const anchor = anchors.size === 1 ? [...anchors][0] : null;

    // Assign the entire squad together so a repeated OCR name cannot silently
    // be credited to two players, and a duplicated alias can be disambiguated
    // only when the remaining roster evidence makes one assignment unique.
    const resolved = resolveRegisteredIdentities(
      values.flatMap(({ value }, index) =>
        value && (anchor || lookup(value.text).length === 1)
          ? [
              {
                key: String(index),
                text: value.text,
                teamId: anchor ?? undefined,
              },
            ]
          : [],
      ),
      roster,
    );
    const detected: Detection[] = [];
    for (const [index, row] of group.players.entries()) {
      const { value, sameIdentity } = values[index];
      if (!value) {
        if (row.name.status === "conflicting" || row.kills.status !== "missing")
          issues.add("A player row needs identity verification.");
        continue;
      }
      if (sameIdentity)
        issues.add("Confirm alternate transcriptions of a roster name.");
      let matches = resolved.has(String(index))
        ? [resolved.get(String(index))!]
        : [];
      let fuzzy = false;
      if (!matches.length && lookup(value.text).length === 0 && anchor) {
        const [best, runnerUp] = suggestPlayerIdentities(value.text, roster, {
          teamId: anchor,
          limit: 2,
        });
        if (
          best?.evidence === "ocr-similar" &&
          best.score >= 0.82 &&
          best.margin >= 0.11 &&
          (!runnerUp || runnerUp.score < 0.82)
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
        raw: value.text,
        kills,
        confidence: value.confidence,
        killConfidence: row.kills.value?.confidence,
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
