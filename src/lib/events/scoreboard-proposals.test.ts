import { test } from "node:test";
import assert from "node:assert/strict";
import { proposeScoreboard } from "./scoreboard-proposals.ts";
import type { Candidate } from "./recognition.ts";
import type { Evidence, ScreenRead } from "./layout-evidence.ts";

const field = (text: string): Evidence => ({
  text,
  confidence: 93,
  box: [0.1, 0.2, 0.1, 0.1],
});
const candidate = (ign: string, slot: number, teamId = "a"): Candidate => ({
  id: teamId + slot,
  teamId,
  teamName: teamId,
  ign,
  slot,
});
const roster = [
  candidate("AlphaBlue", 1),
  candidate("StarFrost", 2),
  candidate("Rival", 1, "b"),
];
const read = (second: string, kills: string): ScreenRead => ({
  kind: "result",
  groups: [
    {
      number: 3,
      rows: [
        { name: field("AlphaBlue"), kills: field("0") },
        { name: field(second), kills: field(kills) },
      ],
    },
  ],
});

test("a unique roster anchor permits reviewing a similar teammate, with zero kills preserved", () => {
  const result = proposeScoreboard(read("StarFrosl", "12"), roster);
  assert.equal(result.teams.length, 1);
  assert.deepEqual(
    result.teams[0].players.map(({ kills, uncertain }) => [kills, uncertain]),
    [
      [0, false],
      [12, true],
    ],
  );
  assert.equal(result.teams[0].placement, 3);
});

test("mixed identities do not produce a team, and duplicate evidence does not add kills", () => {
  assert.equal(proposeScoreboard(read("Rival", "2"), roster).teams.length, 0);
  const first = read("StarFrost", "12");
  const repeated = proposeScoreboard([first, first], roster);
  assert.deepEqual(
    repeated.teams[0].players.map(({ kills }) => kills),
    [0, 12],
  );
  assert.deepEqual(
    proposeScoreboard(
      [first, read("StarFrost", "2")],
      roster,
    ).teams[0].players.map(({ kills }) => kills),
    [0, null],
  );
});

test("different confirmed spellings can identify one roster member while kills stay disputed", () => {
  const aliases = roster.map((player) =>
    player.id === "a2"
      ? { ...player, aliases: ["StarFrost!", "Star Frost"] }
      : player,
  );
  const proposal = proposeScoreboard(
    [read("StarFrost!", "7"), read("Star Frost", "8")],
    aliases,
  ).teams[0];
  assert.equal(proposal.players[1].player.id, "a2");
  assert.equal(proposal.players[1].kills, null);
  assert.equal(proposal.players[1].uncertain, true);
});
