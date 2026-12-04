import assert from "node:assert/strict";
import test from "node:test";
import { eventScoring } from "../src/lib/events/scoring.ts";

const placements = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];

test("new events use all twelve Free Fire placement values and one point per kill", () => {
  assert.deepEqual(eventScoring(new FormData()), {
    points: placements,
    multiplier: 1,
  });
});

test("custom scoring retains zero kills and zero-point placements", () => {
  const form = new FormData();
  form.set("scoring_mode", "custom");
  form.set("multiplier", "0");
  placements.forEach((points, index) =>
    form.set("p" + (index + 1), String(points * 2)),
  );
  assert.deepEqual(eventScoring(form), {
    points: placements.map((p) => p * 2),
    multiplier: 0,
  });
  form.delete("p12");
  assert.equal(eventScoring(form), null);
  form.set("scoring_mode", "standard");
  assert.deepEqual(eventScoring(form), { points: placements, multiplier: 1 });
});
