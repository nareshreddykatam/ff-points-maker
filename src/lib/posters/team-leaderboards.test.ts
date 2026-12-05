import assert from "node:assert/strict";
import test from "node:test";
import { rankPosterTeams } from "./team-leaderboards.ts";

test("leaderboards use recorded results and raw kills, preserving official order for ties", () => {
  const rows = [
    {
      rank: 1,
      id: "overall",
      matches_played: 2,
      total_points: 30,
      raw_kills: 8,
      placement_points: 26,
    },
    {
      rank: 2,
      id: "kills",
      matches_played: 2,
      total_points: 24,
      raw_kills: 10,
      placement_points: 12,
    },
    {
      rank: 3,
      id: "placement",
      matches_played: 2,
      total_points: 18,
      raw_kills: 8,
      placement_points: 28,
    },
    {
      rank: 4,
      id: "zero",
      matches_played: 1,
      total_points: 0,
      raw_kills: 0,
      placement_points: 0,
    },
    {
      rank: 5,
      id: "absent",
      matches_played: 0,
      total_points: 0,
      raw_kills: 0,
      placement_points: 0,
    },
  ];
  assert.deepEqual(
    rankPosterTeams(rows, "total_points").map((row) => row.id),
    ["overall", "kills", "placement", "zero"],
  );
  assert.deepEqual(
    rankPosterTeams(rows, "raw_kills").map((row) => [row.rank, row.id]),
    [
      [1, "kills"],
      [2, "overall"],
      [3, "placement"],
      [4, "zero"],
    ],
  );
  assert.deepEqual(
    rankPosterTeams(rows, "placement_points").map((row) => row.id),
    ["placement", "overall", "kills", "zero"],
  );
  assert.deepEqual(
    rankPosterTeams([{ rank: 1, matches_played: 1 }], "raw_kills"),
    [],
  );
  assert.equal(rows[1].rank, 2);
});
