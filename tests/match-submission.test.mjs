import assert from "node:assert/strict";
import test from "node:test";
import {
  matchTeamOrder,
  matchesTeamSearch,
  matchSubmissionBlocker,
} from "../src/lib/events/player-entry.ts";

test("lobby search keeps numeric slot order and identifies unassigned teams", () => {
  const teams = [
    { name: "Alpha", slot: 12 },
    { name: "Zeta", slot: 2 },
    { name: "Zenith", slot: null },
    { name: "Omega", slot: 1 },
  ];
  const sorted = matchTeamOrder(teams);
  assert.deepEqual(
    sorted.map((t) => t.slot),
    [1, 2, 12, null],
  );
  assert.deepEqual(
    sorted.filter((t) => matchesTeamSearch(t, "slot 12")).map((t) => t.name),
    ["Alpha"],
  );
  assert.deepEqual(
    sorted.filter((t) => matchesTeamSearch(t, "ZE")).map((t) => t.name),
    ["Zeta", "Zenith"],
  );
  assert.deepEqual(
    sorted.filter((t) => matchesTeamSearch(t, "1")).map((t) => t.name),
    ["Omega"],
  );
});

test("manual submission explains blockers and leaves screenshots optional unless required", () => {
  const input = {
    complete: true,
    uploading: false,
    reason: "Manual",
    requiresEvidence: false,
    hasScreenshot: false,
    hasPlayerBreakdowns: false,
  };
  assert.match(matchSubmissionBlocker(input), /8 to 500/);
  const ready = { ...input, reason: "Verified manually" };
  assert.equal(matchSubmissionBlocker(ready), null);
  assert.match(
    matchSubmissionBlocker({ ...ready, complete: false }),
    /every participating team/,
  );
  assert.match(
    matchSubmissionBlocker({ ...ready, requiresEvidence: true }),
    /screenshot/,
  );
  assert.match(
    matchSubmissionBlocker({
      ...ready,
      requiresEvidence: true,
      hasScreenshot: true,
    }),
    /individual kills/,
  );
  assert.match(matchSubmissionBlocker({ ...ready, uploading: true }), /Wait/);
});
