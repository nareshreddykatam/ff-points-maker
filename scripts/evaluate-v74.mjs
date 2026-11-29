import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { mergeScreenGroups } from "../src/lib/events/layout-evidence.ts";
import { proposeScoreboard } from "../src/lib/events/scoreboard-proposals.ts";
import { evaluateProvisionalGroups } from "../src/lib/events/provisional-scoring.ts";

const [datasetRoot, browserOutputPath, privateOutputPath] = process.argv.slice(2);
assert.ok(
  datasetRoot && browserOutputPath && privateOutputPath,
  "Usage: evaluate-v74.mjs <private-dataset-root> <browser-output.json> <private-output.json>",
);
const dataset = path.resolve(datasetRoot);
const browserOutput = JSON.parse(await fs.readFile(browserOutputPath, "utf8"));
const reference = JSON.parse(
  await fs.readFile(path.join(dataset, "extracted", "reference.json"), "utf8"),
);
const baselinePath = path.resolve("reports/V73_SCORING_BLOCKERS.csv");

function parseCsv(text) {
  const records = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((value) => value !== "")) records.push(row);
      row = [];
    } else field += char;
  }
  if (field || row.length) {
    row.push(field);
    records.push(row);
  }
  const [header, ...values] = records;
  return values.map((record) =>
    Object.fromEntries(header.map((key, index) => [key, record[index] ?? ""])),
  );
}

const normalizeField = (field) => {
  if (!field || typeof field !== "object") return field;
  const box =
    Array.isArray(field.box)
      ? field.box.map(Number)
      : typeof field.box === "string"
        ? field.box.trim().split(/[\s,]+/).map(Number)
        : field.box;
  const visualSignature =
    Array.isArray(field.visualSignature)
      ? field.visualSignature.map(Number)
      : typeof field.visualSignature === "string"
        ? field.visualSignature.trim().split(/[\s,]+/).map(Number)
        : field.visualSignature;
  return { ...field, box, visualSignature };
};

function normalizeScreen(screen) {
  return {
    ...screen,
    groups: (screen.groups ?? []).map((group) => ({
      ...group,
      rows: (group.rows ?? []).map((row) => ({
        ...row,
        name: normalizeField(row.name),
        alternateNames: (row.alternateNames ?? []).map(normalizeField),
        kills: normalizeField(row.kills),
        alternateKills: (row.alternateKills ?? []).map(normalizeField),
      })),
    })),
  };
}

const lobbyScreens =
  browserOutput.matches[0].lobbyScreens?.map(normalizeScreen) ??
  browserOutput.matches[0].captures
    ?.filter((capture) => capture.kind === "lobby")
    .map((capture) => normalizeScreen(capture.screen)) ??
  [];
assert.equal(lobbyScreens.length, 3, "Expected one browser pass over all three lobby screenshots.");
const teams = reference.teams.map((item) => ({
  id: "slot-" + item.slot,
  name: item.team,
  slot: item.slot,
}));
const roster = lobbyScreens.flatMap((screen) =>
  screen.groups.flatMap((group) => {
    const team = teams.find((item) => item.slot === group.number);
    if (!team) return [];
    return group.rows.flatMap((row, index) => {
      const fields = [row.name, ...(row.alternateNames ?? [])]
        .filter((item) => item?.text && item.confidence >= 50)
        .sort((a, b) => b.confidence - a.confidence);
      const display = fields[0];
      if (!display) return [];
      const names = [...new Set(fields.map((item) => String(item.text).trim()))];
      return [{
        id: team.id + "-player-" + (index + 1),
        teamId: team.id,
        teamName: team.name,
        ign: String(display.text).trim(),
        aliases: names.filter((name) => name !== String(display.text).trim()),
        slot: index + 1,
        substitute: index >= 4,
      }];
    });
  }),
);
const uniqueRoster = [...new Map(roster.map((player) => [player.id, player])).values()];
const baseline = parseCsv(await fs.readFile(baselinePath, "utf8"));
const baselineByGroup = new Map(
  baseline.map((row) => [row.pair + ":" + row.placement, row]),
);
const points = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];
const blockers = [];
const detailedPairs = [];

for (const match of browserOutput.matches) {
  const resultScreens = match.captures.map((capture) => normalizeScreen(capture.screen));
  const merged = mergeScreenGroups(resultScreens, "result");
  const proposals = proposeScoreboard([...resultScreens, ...lobbyScreens], uniqueRoster);
  const controlledConfirmedLineups = Object.fromEntries(teams.map((team) => [team.id, true]));
  const stageB = evaluateProvisionalGroups(
    merged,
    proposals.teams,
    uniqueRoster,
    teams,
    points,
    2,
    controlledConfirmedLineups,
  );
  const stageC = evaluateProvisionalGroups(
    merged,
    proposals.teams,
    uniqueRoster,
    teams,
    points,
    2,
    {},
  );
  const byPlacementB = new Map(stageB.map((row) => [row.placement, row]));
  const byPlacementC = new Map(stageC.map((row) => [row.placement, row]));
  const rowOutput = [];
  for (let placement = 1; placement <= 12; placement++) {
    const b = byPlacementB.get(placement);
    const c = byPlacementC.get(placement);
    const controlled = b
      ? {
          ...b,
          provisional: b.provisional
            ? {
                ...b.provisional,
                lineupEvidence: "controlled-test-confirmation",
              }
            : null,
        }
      : null;
    const original = baselineByGroup.get(match.pair + ":" + placement);
    blockers.push({
      pair: match.pair,
      placement,
      v73Blocked: original?.disposition !== "provisional team score",
      v73Blockers: original?.blockerCategories ?? "missing placement",
      controlledRosterEligible: !!b?.scoreEligible,
      controlledRosterBlockers: b?.blockers.join("; ") ?? "missing placement",
      controlledRosterWarnings: b?.warnings.join("; ") ?? "",
      autoInferenceEligible: !!c?.scoreEligible,
      autoInferenceBlockers: c?.blockers.join("; ") ?? "missing placement",
      autoInferenceWarnings: c?.warnings.join("; ") ?? "",
      organizerReviewedEligible: false,
      organizerReviewedDisposition: "not run: no genuine organiser confirmation available",
    });
    rowOutput.push({
      placement,
      observed: !!c,
      observedRows: c?.observedRows ?? 0,
      teamId: c?.teamId ?? null,
      teamName: c?.teamName ?? null,
      stageB: controlled,
      stageC: c,
    });
  }
  const provisional = stageC.filter((row) => row.scoreEligible);
  detailedPairs.push({
    pair: match.pair,
    source: "local Chromium OCR on the original result screenshots",
    roster: {
      provenance: "controlled test roster derived from OCR on the lobby screenshots and organiser-supplied slot mapping; not independently confirmed",
      playerCount: uniqueRoster.length,
      teamCount: teams.length,
      namesMissingFromLobbyOCR: teams.reduce(
        (sum, team) => sum + Math.max(0, 4 - uniqueRoster.filter((player) => player.teamId === team.id).length),
        0,
      ),
    },
    teamIdentityProposals: proposals.teams.map((proposal) => ({
      placement: proposal.placement,
      teamId: proposal.teamId,
      teamName: proposal.teamName,
      exactPlayerEvidence: proposal.players.filter(
        (entry) => entry.identityMethod === "ocr-exact" || entry.identityMethod === "ocr-alias",
      ).length,
      players: proposal.players.map((entry) => ({
        rowIndex: entry.rowIndex,
        playerId: entry.player.id,
        identityMethod: entry.identityMethod,
        confidence: entry.confidence,
        kills: entry.kills,
        killConfidence: entry.killConfidence,
      })),
    })),
    groups: rowOutput,
    provisionalTeamScores: provisional.map((row) => ({
      placement: row.placement,
      teamId: row.teamId,
      teamName: row.teamName,
      ...row.provisional,
      blockers: row.blockers,
      identifiedPlayers: row.identifiedPlayers,
      pendingAttributionRows: row.pendingAttributionRows,
    })),
    completeProvisionalMatch: provisional.length === 12,
    browserTiming: {
      cachedRosterReused: match.rosterCacheReused,
      rosterRegistrationMs: match.pair === 1 ? browserOutput.rosterRegistrationMs : 0,
      resultRecognitionMs: match.resultRecognitionMs,
    },
  });
}

const summary = {
  groupCount: blockers.length,
  v73ProvisionalGroups: blockers.filter((row) => !row.v73Blocked).length,
  controlledRosterEligibleGroups: blockers.filter((row) => row.controlledRosterEligible).length,
  automaticInferenceEligibleGroups: blockers.filter((row) => row.autoInferenceEligible).length,
  organizerReviewedGroups: 0,
  genuinelyConfirmedOrganizerEvidence: false,
  completeProvisionalMatches: detailedPairs.filter((pair) => pair.completeProvisionalMatch).length,
  baselineV73BlockerOccurrences: Object.fromEntries(
    baseline
      .flatMap((row) => (row.blockerCategories ?? "").split(";").map((value) => value.trim()).filter(Boolean))
      .reduce((counts, blocker) => counts.set(blocker, (counts.get(blocker) ?? 0) + 1), new Map()),
  ),
  controlledRosterHardBlockerOccurrences: Object.fromEntries(
    blockers
      .flatMap((row) => row.controlledRosterBlockers.split("; ").filter(Boolean))
      .reduce((counts, blocker) => counts.set(blocker, (counts.get(blocker) ?? 0) + 1), new Map()),
  ),
  controlledRosterWarningOccurrences: Object.fromEntries(
    blockers
      .flatMap((row) => row.controlledRosterWarnings.split("; ").filter(Boolean))
      .reduce((counts, blocker) => counts.set(blocker, (counts.get(blocker) ?? 0) + 1), new Map()),
  ),
  autoInferenceHardBlockerOccurrences: Object.fromEntries(
    blockers
      .flatMap((row) => row.autoInferenceBlockers.split("; ").filter(Boolean))
      .reduce((counts, blocker) => counts.set(blocker, (counts.get(blocker) ?? 0) + 1), new Map()),
  ),
  autoInferenceWarningOccurrences: Object.fromEntries(
    blockers
      .flatMap((row) => row.autoInferenceWarnings.split("; ").filter(Boolean))
      .reduce((counts, blocker) => counts.set(blocker, (counts.get(blocker) ?? 0) + 1), new Map()),
  ),
  liveApplicationProposedTeams: browserOutput.matches.reduce(
    (sum, match) => sum + Number(match.summary?.match(/(\d+) proposed teams/)?.[1] ?? 0),
    0,
  ),
  liveApplicationProvisionalTeamScores: browserOutput.matches.reduce(
    (sum, match) => sum + Number(match.summary?.match(/(\d+) provisional team scores/)?.[1] ?? 0),
    0,
  ),
};

const csvHeaders = [
  "pair",
  "placement",
  "v73Blocked",
  "v73Blockers",
  "controlledRosterEligible",
  "controlledRosterBlockers",
  "controlledRosterWarnings",
  "autoInferenceEligible",
  "autoInferenceBlockers",
  "autoInferenceWarnings",
  "organizerReviewedEligible",
  "organizerReviewedDisposition",
];
const quote = (value) => '"' + String(value ?? "").replaceAll('"', '""') + '"';
const csv = [csvHeaders.join(","), ...blockers.map((row) => csvHeaders.map((key) => quote(row[key])).join(","))].join("\n") + "\n";
await fs.writeFile(path.resolve("reports/V74_BLOCKER_COMPARISON.csv"), csv);

const detail = {
  generatedAt: new Date().toISOString(),
  referenceStatus: "AI-assisted screenshot transcriptions; not independently verified ground truth",
  controlledInputs: {
    rosterNames: "OCR candidates from the three real lobby screenshots",
    slotToTeam: "organiser-supplied slot list",
    killValuesOrStandingsFedToRecognition: false,
    rosterConfirmation: "synthetic controlled input only; not organiser-confirmed",
  },
  scenarios: {
    A: "Existing V7.3 workflow blockers are read from its recorded blocker report for the same six pairs.",
    B: "Controlled lobby-OCR roster with synthetic test confirmation; not genuine organiser approval.",
    C: "Same controlled roster with automatic lineup inference and provisional scoring.",
    D: "Not run because genuine organiser confirmation is unavailable.",
  },
  summary,
  liveBrowserRun: {
    source: "Actual local Chromium interaction with the existing isolated shared-workspace scrim.",
    matchSummaries: browserOutput.matches.map((match) => ({
      pair: match.pair,
      rosterCacheReused: match.rosterCacheReused,
      resultRecognitionMs: match.resultRecognitionMs,
      pageFlowMs: match.pageFlowMs,
      summary: match.summary,
      screenGroupCounts: match.captures.map((capture) => capture.screen.groups?.length ?? 0),
      screenPlacements: match.captures.map((capture) => (capture.screen.groups ?? []).map((group) => group.number)),
    })),
    nonReadRequests: browserOutput.nonReadRequests,
    isolatedFixtureRosterAvailability: "The available shared-workspace fixture had no matching registered player names for this screenshot set; live UI proposals therefore remained zero.",
  },
  pairs: detailedPairs,
  safety: {
    productionChanged: false,
    databaseChanged: false,
    heldBackDatasetRead: false,
    modelTrained: false,
    posterTotalsUsedForRecognition: false,
  },
};
await fs.mkdir(path.dirname(path.resolve(privateOutputPath)), { recursive: true });
await fs.writeFile(path.resolve(privateOutputPath), JSON.stringify(detail, null, 2) + "\n");
console.log(JSON.stringify({ summary, privateOutputPath: path.resolve(privateOutputPath), blockerCsv: path.resolve("reports/V74_BLOCKER_COMPARISON.csv") }, null, 2));
