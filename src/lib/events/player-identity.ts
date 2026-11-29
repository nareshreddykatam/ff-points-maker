import { normalizeIgn, similarity, type Candidate } from "./recognition.ts";

export type IdentitySuggestion = {
  player: Candidate;
  score: number;
  evidence: "exact" | "alias" | "ocr-similar";
  margin: number;
};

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
