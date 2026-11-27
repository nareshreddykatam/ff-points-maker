import assert from "node:assert/strict";
import { test } from "node:test";
import { compareShadowMatch } from "./shadow-comparison.ts";

const rules = {
  placements: [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0],
  multiplier: 1,
};
const official = [
  {
    id: "a",
    placement: 1,
    players: [{ id: "a1", kills: 4 }],
    points: 16,
    rank: 1,
  },
  {
    id: "b",
    placement: 2,
    players: [{ id: "b1", kills: 1 }],
    points: 10,
    rank: 2,
  },
];
test("shadow shows differences in identities, kills, points and rankings", () => {
  const result = compareShadowMatch(
    [
      {
        id: "a",
        name: "Alpha",
        placement: 2,
        players: [{ id: "a2", kills: 0 }],
        complete: true,
      },
      {
        id: "b",
        name: "Bravo",
        placement: 1,
        players: [{ id: "b1", kills: 8 }],
        complete: true,
      },
    ],
    official,
    rules,
  );
  for (const kind of [
    "unexpectedIdentity",
    "individualKills",
    "points",
    "ranking",
    "placement",
  ])
    assert.ok(
      result.corrections.some(
        (field) => field.kind === kind && field.status === "incorrect",
      ),
    );
});
test("an uncertain zero and incomplete placement do not turn into published-style estimates", () => {
  const result = compareShadowMatch(
    [
      {
        id: "a",
        name: "Alpha",
        placement: 1,
        players: [{ id: "a1", kills: 0, uncertain: true }],
        complete: true,
      },
    ],
    official,
    rules,
  );
  assert.ok(
    result.fields
      .filter((field) =>
        ["individualKills", "points", "ranking"].includes(field.kind),
      )
      .every((field) => field.status === "missing"),
  );
  assert.deepEqual(result.coverage, { covered: 1, total: 10 });
});
