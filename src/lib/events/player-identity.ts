import { normalizeIgn, similarity, type Candidate } from "./recognition.ts";

export type IdentitySuggestion = {
  player: Candidate;
  score: number;
  evidence: "exact" | "alias" | "ocr-similar";
  margin: number;
};

export type IdentityObservation = {
  key: string;
  text: string;
  teamId?: string;
};

/** Resolve exact IGN/alias evidence as a one-to-one assignment for a group. */
export function resolveRegisteredIdentities(
  observations: IdentityObservation[],
  roster: Candidate[],
) {
  const options = observations.map((observation) => {
    const observed = normalizeIgn(observation.text);
    const scores = new Map<string, { player: Candidate; score: number }>();
    if (!observed) return [];
    for (const player of roster) {
      if (observation.teamId && player.teamId !== observation.teamId) continue;
      const names = [player.ign, ...(player.aliases ?? [])];
      const index = names.findIndex((name) => normalizeIgn(name) === observed);
      if (index < 0) continue;
      const score = index === 0 ? 1000 : 990;
      const previous = scores.get(player.id);
      if (!previous || previous.score < score)
        scores.set(player.id, { player, score });
    }
    return [...scores.values()].sort(
      (a, b) => b.score - a.score || a.player.id.localeCompare(b.player.id),
    );
  });

  let bestScore = -1;
  const bestAssignments: Map<string, string | null>[] = [];
  const used = new Set<string>();
  const current = new Map<string, string | null>();
  function visit(index: number, score: number) {
    if (index === observations.length) {
      if (score > bestScore) {
        bestScore = score;
        bestAssignments.length = 0;
      }
      if (score === bestScore) bestAssignments.push(new Map(current));
      return;
    }
    const observation = observations[index];
    current.set(observation.key, null);
    visit(index + 1, score);
    for (const option of options[index]) {
      if (used.has(option.player.id)) continue;
      used.add(option.player.id);
      current.set(observation.key, option.player.id);
      visit(index + 1, score + option.score);
      current.set(observation.key, null);
      used.delete(option.player.id);
    }
    current.delete(observation.key);
  }
  visit(0, 0);

  const resolved = new Map<string, Candidate>();
  for (const observation of observations) {
    const identities = new Set(
      bestAssignments.map(
        (assignment) => assignment.get(observation.key) ?? null,
      ),
    );
    if (identities.size !== 1) continue;
    const [identity] = identities;
    if (!identity) continue;
    const player = roster.find((candidate) => candidate.id === identity);
    if (player) resolved.set(observation.key, player);
  }
  return resolved;
}

/**
 * Return review suggestions only. A fuzzy score is a ranking aid, never an
 * identity assertion; callers must keep the row unresolved until a reviewer
 * confirms the person against the screenshot.
 */
export function suggestPlayerIdentities(
  observation: string,
  roster: Candidate[],
  options: { teamId?: string; limit?: number } = {},
): IdentitySuggestion[] {
  const observed = normalizeIgn(observation);
  if (!observed) return [];
  const candidates = roster
    .filter((player) => !options.teamId || player.teamId === options.teamId)
    .map((player) => {
      const names = [player.ign, ...(player.aliases ?? [])];
      const exactAt = names.findIndex(
        (name) => normalizeIgn(name) === observed,
      );
      if (exactAt === 0)
        return { player, score: 1, evidence: "exact" as const, margin: 0 };
      if (exactAt > 0)
        return { player, score: 0.995, evidence: "alias" as const, margin: 0 };

      // OCR commonly confuses these glyphs. Compare both raw normalized text
      // and a deliberately narrow confusable form; never equate the forms.
      const ocr = (value: string) =>
        normalizeIgn(value).replace(/[0o]/g, "o").replace(/[1il]/g, "l");
      const score = Math.max(
        ...names.map((name) => {
          const target = normalizeIgn(name);
          if (observed.length < 4 || target.length < 4) return 0;
          return Math.max(
            similarity(observed, target),
            similarity(ocr(observation), ocr(name)) * 0.97,
          );
        }),
      );
      return { player, score, evidence: "ocr-similar" as const, margin: 0 };
    })
    .filter((candidate) => candidate.score >= 0.55)
    .sort(
      (a, b) => b.score - a.score || a.player.id.localeCompare(b.player.id),
    );
  return candidates.slice(0, options.limit ?? 3).map((candidate, index) => ({
    ...candidate,
    margin: candidate.score - (candidates[index + 1]?.score ?? 0),
  }));
}
