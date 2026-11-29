import assert from "node:assert/strict";
import test from "node:test";
import { scoreBetaDraft, compareBetaRows } from "./beta-scoring.ts";
import { mergeScreenGroups } from "./layout-evidence.ts";
const roster = ["a", "b", "c", "d"].map((id, slot) => ({
  id,
  teamId: "team",
  teamName: "Team",
  ign: id,
  slot,
}));
const points = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];
const teams = [{ id: "team", name: "Team" }];
const groups = mergeScreenGroups(
  [
    {
      kind: "result",
      groups: [
        { number: 1, rows: [] },
        { number: 2, rows: [] },
      ],
    },
  ],
  "result",
);
const edit = {
  team: "team",
  rank: 1,
  players: ["a", "b", "c", "d"],
  kills: ["0", "3", "0", "2"],
  reason: "Reviewed all source kills",
};
test("local beta only calculates complete reviewed rows and preserves confirmed zero", () => {
  assert.deepEqual(
    scoreBetaDraft({ 1: edit }, groups, roster, teams, points, 2),
    [
      {
        id: "team",
        name: "Team",
        kills: 5,
        booyahs: 1,
        placementPoints: 12,
        killPoints: 10,
        total: 22,
      },
    ],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: { ...edit, kills: ["", "3", "0", "2"] } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: { ...edit, reason: "" } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: { ...edit, players: ["a", "b", "d", "d"] } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: edit, 2: { ...edit, rank: 2 } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
});
test("beta uses raw kills, Booyahs, placement points and alphabetical team names in order", () => {
  const row = {
    id: "a",
    name: "A",
    total: 20,
    kills: 4,
    booyahs: 1,
    placementPoints: 4,
    killPoints: 16,
  };
  assert.ok(compareBetaRows(row, { ...row, total: 21 }) > 0);
  assert.ok(compareBetaRows(row, { ...row, kills: 3 }) < 0);
  assert.ok(compareBetaRows(row, { ...row, booyahs: 0 }) < 0);
  assert.ok(compareBetaRows(row, { ...row, placementPoints: 3 }) < 0);
  assert.ok(compareBetaRows(row, { ...row, name: "B" }) < 0);
});
