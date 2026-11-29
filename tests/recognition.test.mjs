import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeIgn,
  recognizeRoster,
} from "../src/lib/events/recognition.ts";
import { suggestPlayerIdentities } from "../src/lib/events/player-identity.ts";
import { resolveRegisteredIdentities } from "../src/lib/events/player-identity.ts";
import {
  changeMatchLineup,
  initialMatchLineups,
  restoreMatchLineups,
  validMatchLineup,
} from "../src/lib/events/match-lineup.ts";
import { isRecognitionReviewDraft } from "../src/lib/events/review-draft.ts";
import { importRosterRows, parseCsv } from "../src/lib/events/roster-import.ts";

const roster = [
  {
    id: "a",
    teamId: "red",
    teamName: "Red",
    ign: "Ａｃｅ★",
    slot: 1,
    uid: "12345678",
    aliases: ["ace-x"],
    tag: "R",
  },
  { id: "b", teamId: "red", teamName: "Red", ign: "Sol", slot: 2 },
  { id: "c", teamId: "red", teamName: "Red", ign: "Reserve", slot: 6 },
  { id: "d", teamId: "blue", teamName: "Blue", ign: "None", slot: 1 },
];
const word = (text, x, y, w = 36, confidence = 99) => ({
  text,
  confidence,
  bbox: { x0: x, x1: x + w, y0: y, y1: y + 16 },
});
const report = (text, words) => ({ text, words, confidence: 99 });

test("normalizes decorative names and extracts kills only in the headed column", () => {
  assert.equal(normalizeIgn("Ａｃｅ★"), "ace");
  const result = recognizeRoster(
    report("Placement 2\nPlayer Kills Damage\nAce 7 99\nSOL 2 42", [
      word("Player", 10, 10),
      word("Kills", 200, 10),
      word("Damage", 310, 10),
      word("Ace", 10, 44),
      word("7", 214, 44, 8),
      word("99", 310, 44),
      word("SOL", 10, 70),
      word("2", 214, 70, 8),
      word("42", 310, 70),
    ]),
    roster,
  );
  assert.equal(result.teams[0].placement, 2);
  assert.deepEqual(
    result.teams[0].players.map((p) => [p.player.ign, p.kills]),
    [
      ["Ａｃｅ★", 7],
      ["Sol", 2],
    ],
  );
});

test("flags missing kills and placement and rejects near-tied candidates", () => {
  const missing = recognizeRoster(report("Ace", [word("Ace", 10, 50)]), roster);
  assert.equal(missing.teams[0].players[0].kills, null);
  assert.equal(missing.teams[0].placement, null);
  const overlap = [...roster, { ...roster[0], id: "other", teamId: "other" }];
  assert.equal(
    recognizeRoster(report("Ace", [word("Ace", 10, 50)]), overlap).teams.length,
    0,
  );
});

test("does not apply global placement to multiple teams", () => {
  const result = recognizeRoster(
    report("Placement 1\nKills\nAce 4\nNone 3", [
      word("Kills", 200, 10),
      word("Ace", 0, 40),
      word("4", 215, 40, 8),
      word("None", 0, 70),
      word("3", 215, 70, 8),
    ]),
    roster,
  );
  assert.equal(result.teams.length, 2);
  assert.ok(result.teams.every((team) => team.placement === null));
});

test("CSV handles quoted names and rejects duplicate player UIDs across teams", () => {
  const rows = parseCsv(
    'Team,Tag,IGN,UID,Substitute,Aliases\r\n"Red, one",R,Ａｃｅ,12345678,yes,"ace; ace-x"\r\n',
  );
  const result = importRosterRows(rows);
  assert.equal(result[0].name, "Red, one");
  assert.equal(result[0].players[0].substitute, true);
  assert.throws(
    () => importRosterRows([...rows, ["Blue", "B", "Sol", "12345678"]]),
    /Duplicate player/,
  );
});

test("identity suggestions preserve exact names and verified aliases", () => {
  assert.equal(suggestPlayerIdentities("ＡＣＥ★", roster)[0].player.id, "a");
  const alias = suggestPlayerIdentities("ace-x", roster)[0];
  assert.equal(alias.player.id, "a");
  assert.equal(alias.evidence, "alias");
});

test("OCR confusions rank a suggestion but do not merge nearby identities", () => {
  const candidates = [
    { id: "one", teamId: "red", teamName: "Red", ign: "Pilot", slot: 1 },
    { id: "two", teamId: "red", teamName: "Red", ign: "PiIot", slot: 2 },
  ];
  const suggestions = suggestPlayerIdentities("P1lot", candidates);
  assert.equal(suggestions.length, 2);
  assert.ok(suggestions.every((entry) => entry.evidence === "ocr-similar"));
  assert.notEqual(suggestions[0].player.id, suggestions[1].player.id);
});

test("duplicate registered names remain ambiguous and team filters constrain suggestions", () => {
  const duplicate = [roster[0], { ...roster[0], id: "other", teamId: "other" }];
  assert.deepEqual(
    suggestPlayerIdentities("Ace", duplicate).map((entry) => entry.player.id),
    ["a", "other"],
  );
  assert.deepEqual(
    suggestPlayerIdentities("Ace", duplicate, { teamId: "other" }).map(
      (entry) => entry.player.id,
    ),
    ["other"],
  );
  assert.deepEqual(suggestPlayerIdentities("???", roster), []);
});

test("global identity assignment uses all roster evidence and leaves repeated names unresolved", () => {
  const globalRoster = [
    {
      id: "a",
      teamId: "red",
      teamName: "Red",
      ign: "Ace",
      aliases: ["Buddy"],
      slot: 1,
    },
    {
      id: "b",
      teamId: "red",
      teamName: "Red",
      ign: "Buddy",
      aliases: ["Ace"],
      slot: 2,
    },
  ];
  const resolved = resolveRegisteredIdentities(
    [
      { key: "ace", text: "Ace", teamId: "red" },
      { key: "buddy", text: "Buddy", teamId: "red" },
    ],
    globalRoster,
  );
  assert.equal(resolved.get("ace")?.id, "a");
  assert.equal(resolved.get("buddy")?.id, "b");
  assert.deepEqual(
    [
      ...resolveRegisteredIdentities(
        [
          { key: "first", text: "Ace" },
          { key: "second", text: "Ace" },
        ],
        [globalRoster[0], { ...globalRoster[0], id: "duplicate" }],
      ),
    ],
    [],
  );
});

test("match lineups default to four starters, restore a match-specific substitute, and cap at four", () => {
  const matchRoster = Array.from({ length: 6 }, (_, index) => ({
    id: `p${index + 1}`,
    teamId: "t",
    teamName: "Team",
    ign: `P${index + 1}`,
    slot: index + 1,
    substitute: index >= 4,
  }));
  const initial = initialMatchLineups([{ id: "t" }], matchRoster);
  assert.deepEqual(initial.t, ["p1", "p2", "p3", "p4"]);
  const restored = restoreMatchLineups([{ id: "t" }], matchRoster, null, [
    { team_id: "t", player_id: "p1", slot: 1 },
    { team_id: "t", player_id: "p2", slot: 2 },
    { team_id: "t", player_id: "p3", slot: 3 },
    { team_id: "t", player_id: "p5", slot: 5 },
  ]);
  assert.deepEqual(restored.t, ["p1", "p2", "p3", "p5"]);
  assert.equal(validMatchLineup(restored, "t"), true);
  assert.deepEqual(
    changeMatchLineup(restored, "t", "p4", true, matchRoster),
    null,
  );
  const swapped = changeMatchLineup(restored, "t", "p2", false, matchRoster);
  assert.ok(swapped);
  const withSub = changeMatchLineup(swapped, "t", "p6", true, matchRoster);
  assert.deepEqual(withSub?.t, ["p1", "p3", "p5", "p6"]);
  assert.deepEqual(
    restoreMatchLineups([{ id: "t" }], matchRoster, { t: ["p1", "p1"] }).t,
    ["p1", "p2", "p3", "p4"],
  );
});

test("review transfer accepts incomplete drafts but rejects invalid IDs and kill values", () => {
  const draft = [
    {
      teamId: "11111111-1111-4111-8111-111111111111",
      placement: null,
      players: [{ id: "22222222-2222-4222-8222-222222222222", kills: null }],
    },
  ];
  assert.equal(isRecognitionReviewDraft(draft), true);
  assert.equal(
    isRecognitionReviewDraft([
      { ...draft[0], players: [{ ...draft[0].players[0], kills: -1 }] },
    ]),
    false,
  );
  assert.equal(
    isRecognitionReviewDraft([{ ...draft[0], teamId: "not-a-uuid" }]),
    false,
  );
  assert.equal(
    isRecognitionReviewDraft([
      { ...draft[0], players: [{ ...draft[0].players[0], kills: 100 }] },
    ]),
    false,
  );
});
