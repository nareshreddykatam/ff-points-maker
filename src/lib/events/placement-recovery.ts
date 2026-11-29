import type { PlacementCandidate } from "./layout-evidence.ts";

export type PlacementLabelSample = {
  text: string;
  confidence: number;
  scanTop: number;
  source: "sparse" | "isolated" | "visual";
};

type Cluster = {
  number: number;
  tops: number[];
  confidences: number[];
  sources: Set<string>;
};

/**
 * Cluster only ranks observed by OCR in the right panel. Placement order and
 * missing numbers are deliberately never used to synthesize a candidate.
 */
export function recoverObservedPlacements(
  samples: PlacementLabelSample[],
  leftNumbers: number[],
): PlacementCandidate[] {
  const clusters: Cluster[] = [];
  for (const sample of samples) {
    if (!/^(?:[6-9]|1[0-2])$/.test(sample.text)) continue;
    const number = Number(sample.text);
    const prior = clusters.find(
      (item) =>
        item.number === number &&
        item.tops.some((top) => Math.abs(top - sample.scanTop) <= 0.045),
    );
    const cluster =
      prior ??
      ({
        number,
        tops: [],
        confidences: [],
        sources: new Set<string>(),
      } satisfies Cluster);
    if (!prior) clusters.push(cluster);
    cluster.tops.push(sample.scanTop);
    cluster.confidences.push(sample.confidence);
    cluster.sources.add(sample.source);
  }

  const ranked = clusters.map((cluster) => {
    const scanTop =
      cluster.tops.reduce((sum, top) => sum + top, 0) / cluster.tops.length;
    return {
      number: cluster.number,
      // The scan crop begins just above the rank glyph. Preserve the UI row
      // offset used by the prior reader, but allow clipped lower rows.
      top: scanTop - 0.03,
      // Overlapping scan windows often see the same glyph with very
      // different OCR confidence. Keep the strongest observed read so a
      // clear crop is not averaged below the acceptance gate by clipped
      // neighbors.
      confidence: Math.max(...cluster.confidences),
      support: cluster.sources.size,
      repeats: cluster.tops.length,
    };
  });

  const output: PlacementCandidate[] = ranked.map((candidate) => {
    if (candidate.top < 0.17 || candidate.top > 0.94)
      return { ...candidate, accepted: false, reason: "out-of-frame" };
    if (leftNumbers.includes(candidate.number))
      return { ...candidate, accepted: false, reason: "duplicate-rank" };
    if (candidate.confidence < 65)
      return { ...candidate, accepted: false, reason: "weak-evidence" };
    return { ...candidate, accepted: true, reason: "accepted" };
  });
  const eligible = output
    .filter((candidate) => candidate.accepted)
    .sort((a, b) => a.top - b.top);
  const bestOrderedPath = (excluded?: PlacementCandidate) => {
    const items = eligible.filter((candidate) => candidate !== excluded);
    const paths: { length: number; quality: number; items: PlacementCandidate[] }[] = [];
    for (const [index, candidate] of items.entries()) {
      let best = {
        length: 1,
        quality: candidate.support * 100 + candidate.confidence,
        items: [candidate],
      };
      for (let priorIndex = 0; priorIndex < index; priorIndex++) {
        const prior = items[priorIndex];
        if (prior.number >= candidate.number || candidate.top - prior.top < 0.063)
          continue;
        const previous = paths[priorIndex];
        const proposed = {
          length: previous.length + 1,
          quality: previous.quality + candidate.support * 100 + candidate.confidence,
          items: [...previous.items, candidate],
        };
        if (
          proposed.length > best.length ||
          (proposed.length === best.length && proposed.quality > best.quality)
        )
          best = proposed;
      }
      paths.push(best);
    }
    return paths.reduce(
      (best, current) =>
        current.length > best.length ||
        (current.length === best.length && current.quality > best.quality)
          ? current
          : best,
      { length: 0, quality: -1, items: [] as PlacementCandidate[] },
    );
  };
  const bestPath = bestOrderedPath();
  const selected = new Set(bestPath.items);
  for (const candidate of bestPath.items) {
    const alternative = bestOrderedPath(candidate);
    if (
      alternative.length !== bestPath.length ||
      bestPath.quality - alternative.quality >= 12
    )
      continue;
    const competitor = alternative.items.find(
      (item) => Math.abs(item.top - candidate.top) < 0.063 && item.number !== candidate.number,
    );
    if (competitor) {
      selected.delete(candidate);
      selected.delete(competitor);
    }
  }
  const chosenRanks = new Set([...selected].map((candidate) => candidate.number));
  for (const candidate of eligible) {
    if (selected.has(candidate)) continue;
    const index = output.indexOf(candidate);
    output[index] = {
      ...candidate,
      accepted: false,
      reason: chosenRanks.has(candidate.number)
        ? "duplicate-rank"
        : "overlapping-label",
    };
  }
  return output;
}
