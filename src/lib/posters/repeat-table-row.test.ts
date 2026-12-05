import assert from "node:assert/strict";
import test from "node:test";
import { repeatFirstTableRow } from "./repeat-table-row.ts";
import type { PosterMappingV2 } from "./mapping-v2.ts";

const mapping: PosterMappingV2 = {
  schemaVersion: 2,
  layout: "table",
  capacity: 3,
  text: [
    {
      source: "row",
      field: "matches_played",
      rowIndex: 0,
      x: 0.1,
      y: 0.125,
      width: 0.05,
      height: 0.05,
      fontSize: 24,
      color: "#ffffff",
    },
    {
      source: "row",
      field: "matches_played",
      rowIndex: 1,
      x: 0.1,
      y: 0.3,
      width: 0.05,
      height: 0.05,
      fontSize: 24,
      color: "#ffffff",
    },
  ],
};

test("repeat fills missing row fields and preserves existing corrections", () => {
  const completed = repeatFirstTableRow(mapping, 0.125);
  assert.deepEqual(
    completed.text.map((field) => [field.rowIndex, field.y]),
    [
      [0, 0.125],
      [1, 0.3],
      [2, 0.375],
    ],
  );
  assert.equal(mapping.text.length, 2);
});

test("repeat rejects rows outside the artwork and irregular layouts", () => {
  assert.throws(() => repeatFirstTableRow(mapping, 0.5), /beyond/);
  assert.throws(
    () => repeatFirstTableRow({ ...mapping, layout: "podium_table" }, 0.1),
    /regular/,
  );
});
