import test from "node:test";
import assert from "node:assert/strict";
import { posterFieldValue, validatePosterMappingV2 } from "./mapping-v2.ts";

const base = {
  schemaVersion: 2,
  layout: "podium_table",
  capacity: 12,
  text: [
    {
      field: "team_name",
      source: "row",
      rowIndex: 0,
      x: 0.1,
      y: 0.2,
      width: 0.3,
      height: 0.04,
      fontSize: 32,
      color: "#ffffff",
    },
    {
      field: "event_name",
      source: "event",
      x: 0.1,
      y: 0.05,
      width: 0.8,
      height: 0.05,
      fontSize: 36,
      color: "#ffffff",
    },
  ],
};

test("accepts explicit v2 fields for non-tabular layouts", () => {
  assert.equal(validatePosterMappingV2(base), null);
});

test("rejects overlap, out-of-image fields, wrong row sources and undersized capacity", () => {
  assert.match(
    validatePosterMappingV2({
      ...base,
      text: [...base.text, { ...base.text[0], field: "rank" }],
    }) ?? "",
    /overlap/,
  );
  assert.match(
    validatePosterMappingV2({
      ...base,
      text: [{ ...base.text[0], x: 0.8, width: 0.3 }],
    }) ?? "",
    /fit inside/,
  );
  assert.match(
    validatePosterMappingV2({
      ...base,
      text: [{ ...base.text[0], field: "event_name" }],
    }) ?? "",
    /Row field/,
  );
  assert.match(
    validatePosterMappingV2({ ...base, capacity: 0 }) ?? "",
    /Capacity/,
  );
});

test("keeps raw kills, kill points and zero values distinct", () => {
  const data = {
    event_name: "QA",
    date: "",
    version: 1,
    design: {},
    logos: {},
    rows: [
      {
        rank: 1,
        team_id: "a",
        team_name: "A",
        raw_kills: 0,
        kill_points: 0,
        total_points: 12,
      },
    ],
  };
  assert.equal(posterFieldValue("raw_kills", data, data.rows[0]), 0);
  assert.equal(posterFieldValue("kill_points", data, data.rows[0]), 0);
  assert.equal(
    posterFieldValue("placement_points", data, data.rows[0]),
    undefined,
  );
  assert.equal(posterFieldValue("slot_number", data, data.rows[0]), undefined);
});

test("handles malformed image and text regions as validation errors", () => {
  assert.equal(
    validatePosterMappingV2({ ...base, images: {} }),
    "Invalid image regions.",
  );
  assert.equal(
    validatePosterMappingV2({ ...base, text: [null] }),
    "Mapping must contain 1 to 200 text fields.",
  );
});
