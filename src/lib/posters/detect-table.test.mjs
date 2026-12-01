import test from "node:test";
import assert from "node:assert/strict";
import { detectTable, validateMapping } from "./detect-table.ts";

test("rejects invalid dimensions and short row layouts", () => {
  assert.equal(
    detectTable({ width: 2, height: 2, data: new Uint8Array(16) }).status,
    "needs_admin",
  );
  assert.equal(
    detectTable({ width: 200, height: 160, data: new Uint8Array(5) }).status,
    "needs_admin",
  );
  const blank = new Uint8Array(200 * 160 * 4);
  assert.equal(
    detectTable({ width: 200, height: 160, data: blank }).status,
    "needs_admin",
  );
});

test("validates row capacity, all required columns, and overlap", () => {
  const base = {
    rows: 12,
    top: 0.2,
    bottom: 0.8,
    columns: [
      { key: "rank", x: 0, width: 0.1 },
      { key: "team", x: 0.12, width: 0.5 },
      { key: "kills", x: 0.64, width: 0.15 },
      { key: "points", x: 0.81, width: 0.19 },
    ],
  };
  assert.equal(validateMapping(base, 1000, 1000), null);
  assert.match(
    validateMapping({ ...base, rows: 11 }, 1000, 1000) ?? "",
    /12 rows/,
  );
  assert.match(
    validateMapping(
      {
        ...base,
        columns: [...base.columns.slice(0, 3), { ...base.columns[3], x: 0.7 }],
      },
      1000,
      1000,
    ) ?? "",
    /overlap/,
  );
  assert.match(
    validateMapping(
      {
        ...base,
        columns: [
          ...base.columns.slice(0, 3),
          { ...base.columns[3], width: 0 },
        ],
      },
      1000,
      1000,
    ) ?? "",
    /coordinates/,
  );
});
