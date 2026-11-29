import assert from "node:assert/strict";
import test from "node:test";
import {
  changeMatchLineup,
  initialLineupConfirmation,
  initialMatchLineups,
  restoreMatchLineups,
  validMatchLineup,
} from "./match-lineup.ts";

const team = { id: "t1" };
const roster = Array.from({ length: 6 }, (_, index) => ({
  id: `p${index + 1}`,
  teamId: "t1",
  teamName: "Team",
  ign: `Player ${index + 1}`,
  slot: index,
  substitute: index > 3,
}));

test("restores explicit short active lineups and keeps unconfirmed defaults review-only", () => {
  const saved = [
    { team_id: "t1", player_id: "p1", slot: 0 },
    { team_id: "t1", player_id: "p5", slot: 1 },
  ];
  assert.deepEqual(initialMatchLineups([team], roster, saved).t1, ["p1", "p5"]);
  assert.equal(initialLineupConfirmation([team], roster, saved).t1, true);
  assert.equal(initialLineupConfirmation([team], roster).t1, false);
  assert.deepEqual(restoreMatchLineups([team], roster, { t1: ["p2", "p3"] }).t1, ["p2", "p3"]);
});

test("a registered roster of six still limits active lineups to four", () => {
  let selected = { t1: ["p1", "p2", "p3", "p4"] };
  assert.equal(validMatchLineup(selected, "t1"), true);
  assert.equal(changeMatchLineup(selected, "t1", "p5", true, roster), null);
  selected = { t1: ["p1", "p2"] };
  assert.equal(validMatchLineup(selected, "t1"), true);
  assert.deepEqual(changeMatchLineup(selected, "t1", "p5", true, roster)?.t1, ["p1", "p2", "p5"]);
});
