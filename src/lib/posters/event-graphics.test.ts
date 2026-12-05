import test from "node:test";
import assert from "node:assert/strict";
import {
  roadmapPoster,
  scrimSlotPoster,
  teamPosterRoster,
} from "./event-graphics.ts";

test("slot graphics keep real slot numbers and skip unregistered or empty slots", () => {
  const rows = scrimSlotPoster(
    [
      { id: "b", name: "B" },
      { id: "a", name: "A" },
    ],
    [
      { team_id: "b", slot: 8 },
      { team_id: "gone", slot: 2 },
      { team_id: "a", slot: 4 },
    ],
  );
  assert.deepEqual(
    rows.map((row) => [row.rank, row.team_name]),
    [
      [4, "A"],
      [8, "B"],
    ],
  );
});
test("team graphics preserve roster and substitution labels without treating tags as players", () => {
  const [row] = teamPosterRoster(
    [{ id: "a", name: "A", player_tags: ["Alias"] }],
    [
      { team_id: "a", ign: "Reserve", slot: 3, substitute: true },
      { team_id: "a", ign: "Starter", slot: 1, substitute: false },
      { team_id: "b", ign: "Other", slot: 1, substitute: false },
    ],
  );
  assert.deepEqual(row.roster, ["Starter", "Reserve (Sub)"]);
  assert.deepEqual(row.tags, ["Alias"]);
});
test("roadmap separates planned seats and qualification places from results", () => {
  const rows = roadmapPoster(
    [
      { id: "f", name: "Final", ordinal: 2 },
      { id: "o", name: "Opening", ordinal: 1 },
    ],
    [
      { round_id: "o", capacity: 12, match_count: 3, qualifiers: 6 },
      { round_id: "o", capacity: 12, match_count: 3, qualifiers: 6 },
    ],
  );
  assert.equal(
    rows[0].context,
    "2 groups · 24 slots · 6 scheduled matches · 12 qualification places",
  );
  assert.equal(rows[1].context, "Groups to be allocated");
});
