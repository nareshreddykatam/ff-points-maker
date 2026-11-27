import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSlotList, validateSlots } from "./slot-list.ts";

test("parses numbered esports slots and keeps digits in team names", () => {
  const slots = parseSlotList(
    "Slot 4: Delta\n02 - Bravo\n1.Alpha\n3) 4 GOLI GAAND KHOLI",
  );
  assert.deepEqual(
    slots.map(({ name }) => name),
    ["Alpha", "Bravo", "4 GOLI GAAND KHOLI", "Delta"],
  );
  assert.deepEqual(validateSlots(slots, 12), []);
  assert.deepEqual(parseSlotList("4 GOLI GAAND KHOLI\nTeam 2"), [
    { number: 1, name: "4 GOLI GAAND KHOLI" },
    { number: 2, name: "Team 2" },
  ]);
});

test("reports missing, duplicate, empty and out-of-range slots", () => {
  const errors = validateSlots(
    parseSlotList("1. Team A\n1. team a\n13."),
    12,
  ).join(" ");
  for (const message of [
    /Missing slots/,
    /outside/,
    /needs a team name/,
    /Slot 1 appears/,
    /Team team a appears/,
  ])
    assert.match(errors, message);
});
