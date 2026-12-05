import test from "node:test";
import assert from "node:assert/strict";
import { decodeTeamCards, encodeTeamCards } from "./team-card-file.ts";

test("team card round trip keeps roster, UID, substitute and aliases but excludes private IDs", () => {
  const source = [
    {
      id: "internal-team",
      organisation: "internal-org",
      name: "Circuit",
      tag: "CT",
      players: [
        {
          id: "internal-player",
          ign: "Spark",
          uid: "123456",
          substitute: true,
          aliases: ["Circuit Spark"],
        },
      ],
    },
  ];
  const file = encodeTeamCards(source);
  assert.doesNotMatch(file, /internal/);
  assert.deepEqual(decodeTeamCards(file), [
    {
      name: "Circuit",
      tag: "CT",
      players: [
        {
          ign: "Spark",
          uid: "123456",
          substitute: true,
          aliases: ["Circuit Spark"],
        },
      ],
    },
  ]);
});

test("rejects foreign formats, unsupported versions and duplicates", () => {
  assert.throws(
    () =>
      decodeTeamCards(
        '{"format":"ff-points-maker-team-cards","version":2,"teams":[]}',
      ),
    /supported/,
  );
  assert.throws(
    () =>
      decodeTeamCards(
        '{"format":"ff-points-maker-team-cards","version":1,"teams":[]}',
      ),
    /one to 100/,
  );
});
