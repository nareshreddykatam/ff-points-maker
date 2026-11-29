import {
  compareEliminationShapes,
  compareResults,
  mergeFields,
  type ScreenRead,
  type ScoreRow,
} from "./layout-evidence.ts";
import type { Candidate } from "./recognition.ts";

const identity = (value: string) =>
  value.normalize("NFC").replace(/\s+/gu, "").toLowerCase();
export function canMergeBetaScreens(
  first: ScreenRead,
  second: ScreenRead,
  roster: Candidate[],
) {
  if (first.kind !== second.kind) return false;
  const standard = compareResults(first, second);
  if (first.kind !== "result") return false;
  const names = new Map<string, Set<string>>();
  for (const player of roster)
    for (const name of [player.ign, ...(player.aliases ?? [])]) {
      const key = identity(name);
      const ids = names.get(key) ?? new Set<string>();
      ids.add(player.id);
      names.set(key, ids);
    }
  const rows = (screen: ScreenRead) => {
    const found = new Map<
      string,
      { rank: number; ordinal: number; row: ScoreRow }
    >();
    const duplicate = new Set<string>();
    for (const group of screen.groups)
      for (const [ordinal, row] of group.rows.entries()) {
        const observations = [row.name, ...(row.alternateNames ?? [])].filter(
          (e) => !!e,
        );
        const keys = observations.map((e) => names.get(identity(e.text)));
        if (!keys.length || keys.some((ids) => ids?.size !== 1)) continue;
        const ids = new Set(keys.flatMap((ids) => [...ids!]));
        if (ids.size !== 1) continue;
        const id = [...ids][0];
        if (found.has(id)) duplicate.add(id);
        found.set(id, { rank: group.number, ordinal, row });
      }
    return { found, duplicate };
  };
  const left = rows(first),
    right = rows(second);
  if (left.duplicate.size || right.duplicate.size) return false;
  const kills = (row: ScoreRow) =>
    mergeFields([row.kills, ...(row.alternateKills ?? [])].filter((e) => !!e));
  const support = new Map<number, { players: number; kills: number }>();
  for (const [id, a] of left.found) {
    const b = right.found.get(id);
    if (!b) continue;
    if (a.rank !== b.rank || a.ordinal !== b.ordinal) return false;
    const x = kills(a.row),
      y = kills(b.row);
    if (x.value && y.value && x.value.text !== y.value.text) return false;
    const count = support.get(a.rank) ?? { players: 0, kills: 0 };
    count.players++;
    if (x.value && y.value) count.kills++;
    support.set(a.rank, count);
  }
  if (standard.supportingGroups >= 2 && !standard.conflictingGroups)
    return true;
  const shape = compareEliminationShapes(first, second);
  return (
    !!shape &&
    shape.comparable >= 12 &&
    shape.close / shape.comparable >= 0.78 &&
    [...support.values()].filter((g) => g.players >= 2 && g.kills >= 1)
      .length >= 3
  );
}
