import assert from "node:assert/strict";
import test from "node:test";
import { lineupForTeam } from "../src/lib/events/player-entry.ts";

test("lineups have six slots, retain saved names, and reset remembered kills", () => {
  const current = [
    {
      team_id: "team",
      slot: 1,
      player_id: "stable",
      player_name: "Recorded",
      kills: 7,
    },
  ];
  const defaults = [
    {
      team_id: "team",
      slot: 1,
      player_id: "stable",
      player_name: "New name",
      kills: 99,
    },
    {
      team_id: "team",
      slot: 6,
      player_id: "sub",
      player_name: "Sub",
      kills: 99,
    },
  ];
  const lineup = lineupForTeam("team", current, defaults);
  assert.equal(lineup.length, 6);
  assert.deepEqual(lineup[0], { id: "stable", name: "Recorded", kills: 7 });
  assert.deepEqual(lineup[5], { id: "sub", name: "Sub", kills: 0 });
});
