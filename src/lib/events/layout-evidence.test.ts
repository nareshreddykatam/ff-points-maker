import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareResults,
  compareEliminationShapes,
  mergeScreenGroups,
  type Evidence,
  type ScreenRead,
} from "./layout-evidence.ts";

const field = (text: string): Evidence => ({
  text,
  confidence: 90,
  box: [0, 0, 1, 1],
});
const screen = (number: number, kills: string): ScreenRead => ({
  kind: "result",
  groups: [
    {
      number,
      rows: [
        { name: field("Alpha"), kills: field(kills) },
        { name: field("Bravo"), kills: field("0") },
      ],
    },
  ],
});

test("repeated evidence preserves a zero and never adds duplicate kills", () => {
  const first = screen(1, "12");
  const second = screen(2, "2");
  const merged = mergeScreenGroups([first, second, first], "result");
  assert.deepEqual(
    merged.map((group) => group.number),
    [1, 2],
  );
  assert.equal(merged[0].players[0].kills.value?.text, "12");
  assert.equal(merged[0].players[1].kills.value?.text, "0");
  assert.equal(merged[0].players[2].kills.value, undefined);
});

test("conflicting kills remain unresolved and are not pairing evidence", () => {
  const first = screen(1, "12");
  const other = screen(1, "11");
  const [{ players }] = mergeScreenGroups([first, other], "result");
  assert.equal(players[0].kills.value, undefined);
  assert.equal(players[0].kills.candidates.length, 2);
  assert.deepEqual(compareResults(first, other), {
    supportingGroups: 0,
    conflictingGroups: 1,
  });
  assert.deepEqual(compareResults(first, first), {
    supportingGroups: 1,
    conflictingGroups: 0,
  });
});

test("different preprocessing values never prefill a kill count", () => {
  const result = screen(1, "1");
  result.groups[0].rows[0].alternateKills = [field("10")];
  const [group] = mergeScreenGroups([result], "result");
  assert.equal(group.players[0].kills.status, "conflicting");
  assert.equal(group.players[0].kills.value, undefined);
  assert.equal(compareResults(result, screen(1, "1")).supportingGroups, 0);
});

test("matching players and clean kills can support grouping while another kill remains disputed", () => {
  const one = screen(1, "12"),
    two = screen(1, "11");
  const third = { name: field("Charlie"), kills: field("2") };
  one.groups[0].rows.push(third);
  two.groups[0].rows.push(third);
  assert.deepEqual(compareResults(one, two), {
    supportingGroups: 1,
    conflictingGroups: 1,
  });
  assert.equal(
    mergeScreenGroups([one, two], "result")[0].players[0].kills.value,
    undefined,
  );
});

test("visual crop comparison tolerates a small shift but distinguishes unrelated masks", () => {
  const shape = Array.from({ length: 16 }, (_, i) =>
    i >= 4 && i <= 11 ? 0b000011110000 : 0,
  );
  const displaced = Array.from({ length: 16 }, (_, i) =>
    i >= 6 && i <= 13 ? 0b001111000000 : 0,
  );
  const unrelated = Array.from({ length: 16 }, (_, i) =>
    i < 4 ? 0b111100000000 : 0,
  );
  const capture = (rows: number[]): ScreenRead => ({
    kind: "result",
    groups: [],
    signature: Array.from({ length: 20 }, () => rows),
  });
  assert.deepEqual(
    compareEliminationShapes(capture(shape), capture(displaced)),
    { close: 20, comparable: 20 },
  );
  assert.deepEqual(
    compareEliminationShapes(capture(shape), capture(unrelated)),
    { close: 0, comparable: 20 },
  );
});

test("merged fields remember the source capture rather than borrowing the primary crop", () => {
  const primary = screen(1, "3");
  const complement = screen(1, "3");
  const first = primary.groups[0].rows[0];
  const second = complement.groups[0].rows[0];
  first.name = { ...field("Alpha"), confidence: 10 };
  second.name = { ...field("Alpha"), confidence: 90 };
  first.kills = { ...field("3"), confidence: 90 };
  second.kills = { ...field("3"), confidence: 10 };
  const merged = mergeScreenGroups([primary, complement], "result")[0]
    .players[0];
  assert.equal(merged.name.value?.sourceIndex, 1);
  assert.equal(merged.kills.value?.sourceIndex, 0);
});
