import assert from "node:assert/strict";
import test from "node:test";
import { recoverObservedPlacements } from "./placement-recovery.ts";

const sample = (
  text: string,
  scanTop: number,
  source: "sparse" | "isolated" = "sparse",
  confidence = 90,
) => ({ text, scanTop, source, confidence });

test("right-panel placement 11 survives confidence ordering and bottom clipping", () => {
  const placements = recoverObservedPlacements(
    [
      sample("12", 0.95, "sparse", 99),
      sample("12", 0.95, "isolated", 96),
      sample("11", 0.84, "sparse", 82),
      sample("11", 0.84, "isolated", 80),
      sample("9", 0.56, "sparse", 95),
      sample("9", 0.56, "isolated", 92),
    ],
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    placements.filter((item) => item.accepted).map((item) => item.number),
    [12, 11, 9],
  );
});

test("a missing label never becomes an inferred placement", () => {
  assert.deepEqual(
    recoverObservedPlacements([], [1, 2, 3, 4, 5]),
    [],
  );
  assert.equal(
    recoverObservedPlacements([sample("10", 0.6)], [1, 2, 3, 4, 5]).some(
      (candidate) => candidate.number === 11,
    ),
    false,
  );
});

test("weak single-read rank candidates and colliding labels stay unresolved", () => {
  const weak = recoverObservedPlacements([sample("11", 0.7, "sparse", 64)], []);
  assert.equal(weak[0].accepted, false);
  assert.equal(weak[0].reason, "weak-evidence");

  const colliding = recoverObservedPlacements(
    [
      sample("10", 0.65, "sparse"),
      sample("10", 0.65, "isolated"),
      sample("11", 0.67, "sparse"),
      sample("11", 0.67, "isolated"),
    ],
    [],
  );
  assert.ok(colliding.every((candidate) => !candidate.accepted));
  assert.ok(colliding.every((candidate) => candidate.reason === "overlapping-label"));
});

test("a clear overlapping read is not diluted by a clipped low-confidence read", () => {
  const result = recoverObservedPlacements(
    [
      { text: "12", confidence: 25, scanTop: 0.77, source: "sparse" },
      { text: "12", confidence: 89, scanTop: 0.795, source: "sparse" },
      { text: "12", confidence: 80, scanTop: 0.795, source: "isolated" },
    ],
    [1, 2, 3, 4, 5],
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].number, 12);
  assert.equal(result[0].accepted, true);
});
