export type Evidence = {
  text: string;
  confidence: number;
  box: [number, number, number, number];
};
export type ScoreRow = { name?: Evidence; kills?: Evidence };
export type ScreenGroup = { number: number; rows: ScoreRow[] };
export type ScreenRead = { kind: "lobby" | "result"; groups: ScreenGroup[] };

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
  };
}

export function mergeScreenGroups(
  screens: ScreenRead[],
  kind: ScreenRead["kind"],
) {
  const byNumber = new Map<number, ScoreRow[][]>();
  for (const screen of screens) {
    if (screen.kind !== kind) continue;
    for (const group of screen.groups) {
      const reads = byNumber.get(group.number) ?? [];
      reads.push(group.rows);
      byNumber.set(group.number, reads);
    }
  }
  return Array.from(byNumber, ([number, reads]) => ({
    number,
    players: Array.from({ length: 4 }, (_, index) => ({
      name: mergeFields(reads.flatMap((rows) => rows[index]?.name ?? [])),
      kills: mergeFields(reads.flatMap((rows) => rows[index]?.kills ?? [])),
    })),
  })).sort((a, b) => a.number - b.number);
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
      if (row.kills && paired?.kills) {
        if (row.kills.text === paired.kills.text) kills++;
        else differentKills++;
      }
    }
    if (names >= 2 && kills >= 2 && !differentKills) supportingGroups++;
    if (names >= 2 && differentKills) conflictingGroups++;
  }
  return { supportingGroups, conflictingGroups };
}
