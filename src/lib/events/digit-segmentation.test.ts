import assert from "node:assert/strict";
import test from "node:test";
import { findTwoDigitSplit } from "./digit-segmentation.ts";

test("finds a clear valley between touching 1 and 1 glyphs", () => {
  assert.equal(findTwoDigitSplit([0, 8, 8, 0, 8, 8, 0], 10), 3);
});

test("does not force a split through a single broad glyph", () => {
  assert.equal(findTwoDigitSplit([4, 7, 8, 7, 8, 7, 4], 10), null);
  assert.equal(findTwoDigitSplit([0, 8, 8, 0, 8, 8, 0], 14), null);
});
