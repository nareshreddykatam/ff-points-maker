import assert from "node:assert/strict";
import test from "node:test";
import {
  compareNameShapes,
  maximumWeightAssignment,
  normalizeNameShape,
} from "./visual-identity.ts";

test("contrast-normalized templates retain a readable glyph shape", () => {
  const pixels = Array<number>(20 * 8).fill(20);
  for (let y = 1; y < 7; y++)
    for (let x = 4; x < 8; x++) pixels[y * 20 + x] = 235;
  const signature = normalizeNameShape(pixels, 20, 8, 128);
  assert.equal(signature.length, 32 * 12);
  assert.ok(signature.some(Boolean));
  assert.equal(compareNameShapes(signature, signature), 1);
  assert.equal(compareNameShapes(signature, []), 0);
});

test("global assignment does not give the same template to two observations", () => {
  assert.deepEqual(
    maximumWeightAssignment([
      [0.95, 0.91, 0],
      [0.93, 0.2, 0],
    ]),
    [1, 0],
  );
});
