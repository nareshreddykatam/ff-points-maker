import assert from "node:assert/strict";
import test from "node:test";
import { mergeScreenGroups, type Evidence, type ScreenRead } from "./layout-evidence.ts";
import type { Candidate, Proposal } from "./recognition.ts";
import { evaluateProvisionalGroups } from "./provisional-scoring.ts";

const points = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];
const team = { id: "team-a", name: "Team A" };
const roster: Candidate[] = Array.from({ length: 6 }, (_, index) => ({
  id: "player-" + (index + 1),
  teamId: team.id,
  teamName: team.name,
  ign: "Player" + (index + 1),
  slot: index + 1,
  substitute: index >= 4,
}));
const field = (text: string, confidence = 96): Evidence => ({
  text,
  confidence,
  box: [0.1, 0.1, 0.1, 0.03],
});

function screen(
  rows: { name?: string; kills?: string; killConfidence?: number }[],
  placement = 1,
): ScreenRead {
  return {
    kind: "result",
    groups: [
      {
        number: placement,
        rows: rows.map((row) => ({
          ...(row.name ? { name: field(row.name) } : {}),
          ...(row.kills
            ? { kills: field(row.kills, row.killConfidence ?? 96) }
            : {}),
        })),
      },
    ],
  };
}

function proposal(
  rows: { id: string; rowIndex: number; kills: number }[],
  placement = 1,
): Proposal {
  return {
    teamId: team.id,
    teamName: team.name,
    placement,
    confidence: 96,
    issues: [],
    players: rows.map(({ id, rowIndex, kills }) => {
      const player = roster.find((candidate) => candidate.id === id)!;
      return {
        player,
        groupNumber: placement,
        rowIndex,
        raw: player.ign,
        kills,
        confidence: 96,
        killConfidence: 96,
        identityMethod: "ocr-exact",
        identityScore: 1.2,
        identityMargin: 1,
        uncertain: false,
        region: { x0: 0, y0: rowIndex, x1: 1, y1: rowIndex + 1 },
      };
    }),
  };
}

function evaluate(
  input: ScreenRead,
  candidates: Proposal[],
  players = roster,
) {
  return evaluateProvisionalGroups(
    mergeScreenGroups([input], "result"),
    candidates,
    players,
    [team],
    points,
    2,
  );
}

test("reuses the registered starting roster without a redundant lineup checkbox", () => {
  const result = evaluate(
    screen(
      roster.slice(0, 4).map((player, index) => ({
        name: player.ign,
        kills: String(index),
      })),
    ),
    [
      proposal(
        roster.slice(0, 4).map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex,
        })),
      ),
    ],
  )[0];
  assert.equal(result.scoreEligible, true);
  assert.equal(result.provisional?.lineupEvidence, "starting-roster-reused");
  assert.equal(result.provisional?.verified, false);
  assert.equal(result.provisional?.kills, 6);
  assert.equal(result.provisional?.total, 24);
});

test("scores complete team kill rows while leaving unknown player attribution pending", () => {
  const rows = [
    ...roster.slice(0, 2).map((player, index) => ({
      name: player.ign,
      kills: String(index + 1),
    })),
    { kills: "4" },
    { kills: "0" },
  ];
  const result = evaluate(
    screen(rows),
    [
      proposal(
        roster.slice(0, 2).map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex + 1,
        })),
      ),
    ],
  )[0];
  assert.equal(result.scoreEligible, true);
  assert.deepEqual(result.pendingAttributionRows, [2, 3]);
  assert.equal(result.provisional?.kills, 7);
  assert.equal(result.provisional?.playerAttribution, "pending");
  assert.ok(result.warnings.includes("missing or uncertain player identity"));
  assert.ok(result.warnings.includes("active lineup unconfirmed"));
  assert.equal(result.blockers.length, 0);
});

test("holds a team score when any observed kill row is missing or disputed", () => {
  const exact = proposal(
    roster.slice(0, 4).map((player, rowIndex) => ({
      id: player.id,
      rowIndex,
      kills: rowIndex,
    })),
  );
  const conflicted = evaluate(
    screen(
      roster.slice(0, 4).map((player, index) => ({
        name: player.ign,
        kills: index === 2 ? "2" : String(index),
      })),
    ).groups[0] &&
      ({
        kind: "result",
        groups: [
          {
            number: 1,
            rows: roster.slice(0, 4).map((player, index) => ({
              name: field(player.ign),
              kills:
                index === 2
                  ? field("2")
                  : field(String(index)),
              alternateKills:
                index === 2 ? [field("4")] : undefined,
            })),
          },
        ],
      } as ScreenRead),
    [exact],
  )[0];
  assert.equal(conflicted.scoreEligible, false);
  assert.ok(conflicted.blockers.includes("conflicting kill values"));

  const missing = evaluate(
    screen(
      roster.slice(0, 4).map((player, index) => ({
        name: player.ign,
        ...(index === 2 ? {} : { kills: String(index) }),
      })),
    ),
    [exact],
  )[0];
  assert.equal(missing.scoreEligible, false);
  assert.ok(missing.blockers.includes("missing kill value"));
});

test("recognizes a short lineup only from the distinct observed player identities", () => {
  const result = evaluate(
    screen(roster.slice(0, 2).map((player, index) => ({
      name: player.ign,
      kills: String(index + 1),
    }))),
    [
      proposal(
        roster.slice(0, 2).map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex + 1,
        })),
      ),
    ],
  )[0];
  assert.equal(result.scoreEligible, true);
  assert.equal(result.provisional?.activePlayerCount, 2);
  assert.equal(result.provisional?.lineupEvidence, "short-lineup-inferred");
});

test("does not infer a short team from incomplete identity evidence", () => {
  const result = evaluate(
    screen([
      { name: roster[0].ign, kills: "1" },
      { name: roster[1].ign, kills: "2" },
      { kills: "3" },
    ]),
    [
      proposal(
        roster.slice(0, 2).map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex + 1,
        })),
      ),
    ],
  )[0];
  assert.equal(result.scoreEligible, false);
  assert.ok(result.blockers.includes("active lineup unconfirmed"));
  assert.ok(result.warnings.includes("missing or uncertain player identity"));
});

test("recognizes registered substitutes as inferred evidence and rejects duplicate team assignments", () => {
  const substitutePlayers = [roster[0], roster[1], roster[4], roster[5]];
  const input = screen(
    substitutePlayers.map((player, index) => ({
      name: player.ign,
      kills: String(index),
    })),
  );
  const result = evaluate(
    input,
    [
      proposal(
        substitutePlayers.map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex,
        })),
      ),
    ],
  )[0];
  assert.equal(result.scoreEligible, true);
  assert.equal(
    result.provisional?.lineupEvidence,
    "registered-substitutes-inferred",
  );

  const duplicated = evaluate(
    {
      kind: "result",
      groups: [
        input.groups[0],
        {
          number: 2,
          rows: substitutePlayers.map((player, index) => ({
            name: field(player.ign),
            kills: field(String(index)),
          })),
        },
      ],
    },
    [
      proposal(
        substitutePlayers.map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex,
        })),
      ),
      proposal(
        substitutePlayers.map((player, rowIndex) => ({
          id: player.id,
          rowIndex,
          kills: rowIndex,
        })),
        2,
      ),
    ],
  );
  assert.deepEqual(duplicated.map((row) => row.scoreEligible), [false, false]);
  assert.ok(
    duplicated.every((row) => row.blockers.includes("duplicate assignment")),
  );
});
