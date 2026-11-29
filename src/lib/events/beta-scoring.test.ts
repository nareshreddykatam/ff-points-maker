import assert from "node:assert/strict";
import test from "node:test";
import {
  scoreBetaDraft,
  compareBetaRows,
  buildAutomaticBetaDraft,
} from "./beta-scoring.ts";
import { mergeScreenGroups } from "./layout-evidence.ts";
const roster = ["a", "b", "c", "d"].map((id, slot) => ({
  id,
  teamId: "team",
  teamName: "Team",
  ign: id,
  slot,
}));
const points = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];
const teams = [{ id: "team", name: "Team" }];
const groups = mergeScreenGroups(
  [
    {
      kind: "result",
      groups: [
        { number: 1, rows: [] },
        { number: 2, rows: [] },
      ],
    },
  ],
  "result",
);
const edit = {
  team: "team",
  rank: 1,
  players: ["a", "b", "c", "d"],
  kills: ["0", "3", "0", "2"],
  reason: "Reviewed all source kills",
};
test("local beta only calculates complete reviewed rows and preserves confirmed zero", () => {
  assert.deepEqual(
    scoreBetaDraft({ 1: edit }, groups, roster, teams, points, 2),
    [
      {
        id: "team",
        name: "Team",
        kills: 5,
        booyahs: 1,
        placementPoints: 12,
        killPoints: 10,
        total: 22,
      },
    ],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: { ...edit, kills: ["", "3", "0", "2"] } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: { ...edit, reason: "" } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: { ...edit, players: ["a", "b", "d", "d"] } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: edit, 2: { ...edit, rank: 2 } },
      groups,
      roster,
      teams,
      points,
      2,
    ),
    [],
  );
});
test("beta uses raw kills, Booyahs, placement points and alphabetical team names in order", () => {
  const row = {
    id: "a",
    name: "A",
    total: 20,
    kills: 4,
    booyahs: 1,
    placementPoints: 4,
    killPoints: 16,
  };
  assert.ok(compareBetaRows(row, { ...row, total: 21 }) > 0);
  assert.ok(compareBetaRows(row, { ...row, kills: 3 }) < 0);
  assert.ok(compareBetaRows(row, { ...row, booyahs: 0 }) < 0);
  assert.ok(compareBetaRows(row, { ...row, placementPoints: 3 }) < 0);
  assert.ok(compareBetaRows(row, { ...row, name: "B" }) < 0);
});

test("automatic rows require a unique four-player lineup and confident row-aligned kills", () => {
  const proposal = {
    teamId: "team",
    teamName: "Team",
    placement: 1,
    confidence: 96,
    issues: [],
    players: roster.map((player, index) => ({
      player,
      raw: player.ign,
      kills: index === 0 ? 0 : index,
      confidence: 96,
      killConfidence: 94,
      uncertain: false,
      region: { x0: 0, x1: 1, y0: index, y1: index + 1 },
    })),
  };
  const automatic = buildAutomaticBetaDraft([proposal], {
    team: ["a", "b", "c", "d"],
  });
  assert.deepEqual(automatic[1].players, ["a", "b", "c", "d"]);
  assert.deepEqual(automatic[1].kills, ["0", "1", "2", "3"]);
  assert.equal(
    buildAutomaticBetaDraft(
      [
        {
          ...proposal,
          players: proposal.players.map((player, i) =>
            i === 2 ? { ...player, uncertain: true } : player,
          ),
        },
      ],
      { team: ["a", "b", "c", "d"] },
    )[1],
    undefined,
  );
  assert.equal(
    buildAutomaticBetaDraft([proposal], { team: ["a", "b", "c"] })[1],
    undefined,
  );
  assert.equal(
    buildAutomaticBetaDraft(
      [
        {
          ...proposal,
          players: proposal.players.map((player, i) =>
            i === 1 ? { ...player, killConfidence: 79 } : player,
          ),
        },
      ],
      { team: ["a", "b", "c", "d"] },
    )[1],
    undefined,
  );
  assert.equal(
    Object.keys(
      buildAutomaticBetaDraft([proposal, { ...proposal, placement: 2 }], {
        team: ["a", "b", "c", "d"],
      }),
    ).length,
    0,
  );
});

test("a confirmed two-player lineup scores only its observed kills, never absent players as zero", () => {
  const shortRoster = roster.slice(0, 2);
  const shortLineup = { team: ["a", "b"] };
  const shortEdit = {
    ...edit,
    players: ["", "a", "", "b"],
    kills: ["", "3", "", "2"],
  };
  assert.equal(
    scoreBetaDraft(
      { 1: shortEdit },
      groups,
      shortRoster,
      teams,
      points,
      2,
      shortLineup,
      { team: true },
    )[0]?.kills,
    5,
  );
  assert.deepEqual(
    scoreBetaDraft(
      {
        1: {
          ...shortEdit,
          players: ["", "a", "", ""],
          kills: ["", "3", "", ""],
        },
      },
      groups,
      shortRoster,
      teams,
      points,
      2,
      shortLineup,
      { team: true },
    ),
    [],
  );
  assert.deepEqual(
    scoreBetaDraft(
      { 1: shortEdit },
      groups,
      shortRoster,
      teams,
      points,
      2,
      shortLineup,
      { team: false },
    ),
    [],
  );
});

test("automatic scoring accepts an explicitly selected lineup shorter than four", () => {
  const proposal = {
    teamId: "team",
    teamName: "Team",
    placement: 1,
    confidence: 96,
    issues: [],
    players: roster.slice(0, 2).map((player, index) => ({
      player,
      raw: player.ign,
      kills: index,
      confidence: 96,
      killConfidence: 94,
      uncertain: false,
      region: { x0: 0, x1: 1, y0: index, y1: index + 1 },
    })),
  };
  assert.deepEqual(
    buildAutomaticBetaDraft([proposal], { team: ["a", "b"] })[1]?.players,
    ["a", "b"],
  );
  assert.equal(
    buildAutomaticBetaDraft([proposal], { team: ["a", "b", "c"] })[1],
    undefined,
  );
});
