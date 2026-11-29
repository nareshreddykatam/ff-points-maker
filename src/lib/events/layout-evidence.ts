export type Evidence = {
  text: string;
  confidence: number;
  sourceIndex?: number;
  box: [number, number, number, number];
  visualSignature?: number[];
};
export type ScoreRow = {
  name?: Evidence;
  alternateNames?: Evidence[];
  kills?: Evidence;
  alternateKills?: Evidence[];
};
export type ScreenGroup = { number: number; rows: ScoreRow[] };
export type ScreenRead = {
  kind: "lobby" | "result";
  groups: ScreenGroup[];
  signature?: number[][];
  placementCandidates?: PlacementCandidate[];
  rankObservations?: {
    text: string;
    confidence: number;
    scanTop: number;
    source: "sparse" | "isolated" | "visual";
  }[];
};

export type PlacementCandidate = {
  number: number;
  top: number;
  confidence: number;
  support: number;
  accepted: boolean;
  reason: "accepted" | "weak-evidence" | "duplicate-rank" | "overlapping-label" | "out-of-frame";
};

export function mergeFields(fields: Evidence[]) {
  const values = new Map<string, Evidence>();
  for (const field of fields) {
    const key = field.text.trim().normalize("NFKC").toLowerCase();
    if (key && (values.get(key)?.confidence ?? -1) < field.confidence)
      values.set(key, field);
  }
  const candidates = [...values.values()].sort(
    (a, b) => b.confidence - a.confidence,
  );
  return {
    value: candidates.length === 1 ? candidates[0] : undefined,
    candidates,
    status:
      candidates.length > 1
        ? "conflicting"
        : candidates.length === 1
          ? "unverified"
          : "missing",
  };
}

export function mergeScreenGroups(
  screens: ScreenRead[],
  kind: ScreenRead["kind"],
) {
  const byNumber = new Map<
    number,
    { rows: ScoreRow[]; sourceIndex: number }[]
  >();
  for (const [sourceIndex, screen] of screens.entries()) {
    if (screen.kind !== kind) continue;
    for (const group of screen.groups) {
      const reads = byNumber.get(group.number) ?? [];
      reads.push({ rows: group.rows, sourceIndex });
      byNumber.set(group.number, reads);
    }
  }
  return Array.from(byNumber, ([number, reads]) => ({
    number,
    observationCount: reads.length,
    observedRows: Math.max(0, ...reads.map(({ rows }) => rows.length)),
    players: Array.from({ length: 4 }, (_, index) => ({
      name: mergeFields(
        reads.flatMap(({ rows, sourceIndex }) => {
          const row = rows[index];
          return [
            ...(row?.name ? [row.name] : []),
            ...(row?.alternateNames ?? []),
          ].map((field) => ({ ...field, sourceIndex }));
        }),
      ),
      kills: mergeFields(
        reads.flatMap(({ rows, sourceIndex }) =>
          killEvidence(rows[index]).map((field) => ({ ...field, sourceIndex })),
        ),
      ),
    })),
  })).sort((a, b) => a.number - b.number);
}

function killEvidence(row?: ScoreRow): Evidence[] {
  return [...(row?.kills ? [row.kills] : []), ...(row?.alternateKills ?? [])];
}

export function compareResults(first: ScreenRead, second: ScreenRead) {
  let supportingGroups = 0;
  let conflictingGroups = 0;
  if (first.kind !== "result" || second.kind !== "result")
    return { supportingGroups, conflictingGroups };
  for (const group of first.groups) {
    const other = second.groups.find(
      (candidate) => candidate.number === group.number,
    );
    if (!other) continue;
    let names = 0;
    let kills = 0;
    let differentKills = 0;
    for (const [index, row] of group.rows.entries()) {
      const paired = other.rows[index];
      const name = row.name?.text
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "");
      const otherName = paired?.name?.text
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "");
      if (name && name === otherName) names++;
      const left = mergeFields(killEvidence(row));
      const right = mergeFields(killEvidence(paired));
      if (left.status === "conflicting" || right.status === "conflicting")
        differentKills++;
      else if (left.value && right.value) {
        if (left.value.text === right.value.text) kills++;
        else differentKills++;
      }
    }
    if ((names >= 2 && kills >= 2) || (names >= 3 && kills >= 1))
      supportingGroups++;
    if (names >= 2 && differentKills) conflictingGroups++;
  }
  return { supportingGroups, conflictingGroups };
}

export function compareEliminationShapes(
  first: ScreenRead,
  second: ScreenRead,
) {
  if (!first.signature || !second.signature) return null;
  const a = first.signature,
    b = second.signature;
  if (a.length !== 20 || b.length !== 20) return null;
  const bits = (source: number) => {
    let count = 0;
    for (let value = source; value; value &= value - 1) count++;
    return count;
  };
  let close = 0,
    comparable = 0;
  for (const [i, rows] of a.entries()) {
    const other = b[i];
    const n = rows.reduce((sum, row) => sum + bits(row), 0),
      m = other.reduce((sum, row) => sum + bits(row), 0);
    if (n < 8 || m < 8) continue;
    comparable++;
    let best = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const shared = rows.reduce((acc, row, j) => {
          const target = other[j + dy] ?? 0;
          const shifted = dx < 0 ? target >> -dx : target << dx;
          return acc + bits(row & shifted);
        }, 0);
        best = Math.max(best, (2 * shared) / (n + m));
      }
    }
    if (best >= 0.67) close++;
  }
  return { close, comparable };
}
