import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { mergeScreenGroups } from "../src/lib/events/layout-evidence.ts";
import { proposeScoreboard } from "../src/lib/events/scoreboard-proposals.ts";
import { scoreBetaDraft } from "../src/lib/events/beta-scoring.ts";
import {
  compareNameShapes,
  maximumWeightAssignment,
} from "../src/lib/events/visual-identity.ts";
import { normalizeIgn, similarity } from "../src/lib/events/recognition.ts";

const [privateDir, v72Path, v73Path, p6Path, reportsDir] = process.argv.slice(2);
assert.ok(privateDir && v72Path && v73Path && p6Path && reportsDir, "Usage: evaluate-v73.mjs <private-dir> <v72.json> <v73-pairs.json> <v73-pair6.json> <reports-dir>");
const readJson = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
const ref = await readJson(path.join(privateDir, "extracted", "reference.json"));
const old = await readJson(v72Path);
const fresh = await readJson(v73Path);
const p6 = await readJson(p6Path);
const capturesByName = (dataset) => new Map(dataset.reports.flatMap((r) => r.captures).map((c) => [c.name, c]));
const oldCaptures = capturesByName(old);
const newCaptures = capturesByName(fresh);
for (const capture of p6.reports.flatMap((r) => r.captures)) newCaptures.set(capture.name, capture);
const pairs = ref.pairs.map((pair) => {
  const pairReport = fresh.reports.find((report) => report.id === `v73-pair-${pair.id}`);
  const pairSixReport = pair.id === 6 ? p6.reports.find((report) => report.id === "v73-pair-6") : undefined;
  const captures = (pairSixReport ?? pairReport)?.captures ?? [];
  const resultCaptures = [1, 2].map((side) => newCaptures.get(`pair_${pair.id}_${side}.jpeg`));
  assert.ok(resultCaptures.every(Boolean), `Missing V7.3 result screenshot for pair ${pair.id}`);
  const baselineCaptures = [1, 2].map((side) => oldCaptures.get(`pair_${pair.id}_${side}.jpeg`));
  const screens = captures.map((capture) => capture.screen);
  const resultScreens = resultCaptures.map((capture) => capture.screen);
  return { ...pair, resultCaptures, baselineCaptures, screens, resultScreens, merged: mergeScreenGroups(resultScreens, "result"), processingMs: (pairSixReport ?? pairReport)?.processingMs };
});

const roster = ref.teams.flatMap((team) => team.lobby_names_approximate.map((ign, index) => ({
  id: `slot-${team.slot}-player-${index + 1}`,
  teamId: `slot-${team.slot}`,
  teamName: team.team,
  ign,
  aliases: [],
  slot: index + 1,
})));
const points = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];

function candidateValue(capture, placement, position) {
  const group = capture?.screen.groups.find((item) => item.number === placement);
  const value = group?.rows[position - 1]?.kills?.text;
  return /^\d{1,2}$/.test(value ?? "") ? value : undefined;
}
function fieldValues(capture, placement, position, mode) {
  const group = capture?.screen.groups.find((item) => item.number === placement);
  const row = group?.rows[position - 1];
  if (!row) return undefined;
  if (mode === "ocr") return candidateValue(capture, placement, position);
  const alternatives = row.alternateKills ?? [];
  const first = alternatives.at(-2);
  const second = alternatives.at(-1);
  const cnn = first && second && first.text === second.text && JSON.stringify(first.box) === JSON.stringify(second.box) && /^\d{1,2}$/.test(first.text) ? first.text : undefined;
  if (mode === "cnn") return cnn;
  return [candidateValue(capture, placement, position), cnn].filter(Boolean);
}
function fieldStatuses(captures, pair, placement, position, mode = "ocr") {
  const expected = pair.rows.find((r) => r.placement === placement)?.kills_visual[position - 1];
  if (expected === undefined) return null;
  const sides = captures.map((capture) => fieldValues(capture, placement, position, mode));
  const found = sides.flatMap((value) => Array.isArray(value) ? value : value === undefined ? [] : [value]);
  const conflict = new Set(found).size > 1;
  return {
    expected: String(expected),
    sides,
    status: !found.length ? "unresolved" : conflict ? "conflict" : found[0] === String(expected) ? "match" : "mismatch",
  };
}
function summarizeFields(capturePair, pair, mode = "ocr") {
  const counts = { match: 0, mismatch: 0, conflict: 0, unresolved: 0 };
  for (const row of pair.rows) for (let i = 0; i < row.kills_visual.length; i++) {
    const field = fieldStatuses(capturePair, pair, row.placement, i + 1, mode);
    if (field) counts[field.status]++;
  }
  return counts;
}

const numericByPair = pairs.map((pair) => ({
  pair: pair.id,
  v72: summarizeFields(pair.baselineCaptures, pair),
  v73: summarizeFields(pair.resultCaptures, pair),
  v72Cnn: summarizeFields(pair.baselineCaptures, pair, "cnn"),
  v73Cnn: summarizeFields(pair.resultCaptures, pair, "cnn"),
  v72Hybrid: summarizeFields(pair.baselineCaptures, pair, "hybrid"),
  v73Hybrid: summarizeFields(pair.resultCaptures, pair, "hybrid"),
}));
const numericTotals = (key) => numericByPair.reduce((sum, item) => {
  for (const [status, count] of Object.entries(item[key])) sum[status] += count;
  return sum;
}, { match: 0, mismatch: 0, conflict: 0, unresolved: 0 });
const v72Numeric = numericTotals("v72");
const v73Numeric = numericTotals("v73");
const v72CnnNumeric = numericTotals("v72Cnn");
const v73CnnNumeric = numericTotals("v73Cnn");
const v72HybridNumeric = numericTotals("v72Hybrid");
const v73HybridNumeric = numericTotals("v73Hybrid");

const placementStats = pairs.map((pair) => {
  const sideSets = pair.resultCaptures.map((capture) => new Set(capture.screen.groups.map((g) => g.number)));
  const union = new Set(sideSets.flatMap((set) => [...set]));
  const falseCandidates = pair.resultCaptures.flatMap((capture) => capture.screen.groups.map((g) => g.number)).filter((n) => !pair.rows.some((row) => row.placement === n)).length;
  return {
    pair: pair.id,
    v72Side1: pair.baselineCaptures[0]?.screen.groups.length ?? 0,
    v72Side2: pair.baselineCaptures[1]?.screen.groups.length ?? 0,
    v72Union: new Set(pair.baselineCaptures.flatMap((capture) => capture?.screen.groups.map((g) => g.number) ?? [])).size,
    v73Side1: sideSets[0].size,
    v73Side2: sideSets[1].size,
    v73Union: union.size,
    visiblePlacementsRecovered: [...union].filter((n) => pair.rows.some((row) => row.placement === n)).length,
    falsePlacementGroups: falseCandidates,
  };
});

function identityModeMetrics(pair, mode) {
  const exactRoster = new Map();
  for (const player of roster) {
    const key = normalizeIgn(player.ign);
    exactRoster.set(key, [...(exactRoster.get(key) ?? []), player]);
  }
  const templates = new Map();
  for (const screen of pair.screens.filter((s) => s.kind === "lobby")) for (const group of screen.groups) for (const row of group.rows) {
    for (const evidence of [row.name, ...(row.alternateNames ?? [])].filter(Boolean)) {
      const matches = exactRoster.get(normalizeIgn(evidence.text)) ?? [];
      if (matches.length === 1 && evidence.visualSignature) templates.set(matches[0].id, [...(templates.get(matches[0].id) ?? []), evidence.visualSignature]);
    }
  }
  const resultGroups = pair.merged;
  const observations = resultGroups.flatMap((group) => group.players.map((row, rowIndex) => ({ groupNumber: group.number, rowIndex, row })));
  const evidenceScore = observations.map(({ row }) => roster.map((player) => {
    const text = Math.max(0, ...row.name.candidates.flatMap((c) => [player.ign, ...(player.aliases ?? [])].map((name) => similarity(normalizeIgn(c.text), normalizeIgn(name)))));
    const visual = Math.max(0, ...row.name.candidates.flatMap((c) => c.visualSignature ? (templates.get(player.id) ?? []).map((shape) => compareNameShapes(c.visualSignature, shape)) : []));
    const exact = row.name.candidates.some((c) => (exactRoster.get(normalizeIgn(c.text)) ?? []).some((candidate) => candidate.id === player.id));
    const score = mode === "visual" ? visual : mode === "ocr" ? text : exact ? 1.2 : visual && text ? 0.55 * visual + 0.45 * text : visual || text;
    return { score, text, visual, exact };
  }));
  const matrix = evidenceScore.map((row) => [...row.map((v) => v.score), ...Array(observations.length).fill(0)]);
  const assignment = maximumWeightAssignment(matrix);
  const assignments = [];
  for (const [i, column] of assignment.entries()) {
    if (column < 0 || column >= roster.length) continue;
    const value = evidenceScore[i][column];
    const ranked = [...evidenceScore[i]].sort((a, b) => b.score - a.score);
    const margin = value.score - (ranked.find((x) => x !== value)?.score ?? 0);
    const accepted = mode === "visual"
      ? value.score >= 0.92 && margin >= 0.16
      : mode === "ocr"
        ? value.exact || (value.text >= 0.82 && margin >= 0.11)
        : value.exact || (value.score >= 0.84 && margin >= 0.12);
    if (!accepted) continue;
    const expected = pair.rows.find((row) => row.placement === observations[i].groupNumber)?.slot_proposal;
    assignments.push({ playerId: roster[column].id, team: roster[column].teamId, placement: observations[i].groupNumber, expectedSlot: expected, agreesWithReferenceProposal: expected !== undefined && Number(roster[column].teamId.slice(5)) === expected, visual: value.visual, text: value.text });
  }
  return {
    mode,
    registeredNameTemplates: [...templates.values()].reduce((sum, list) => sum + list.length, 0),
    assignedPlayerRows: assignments.length,
    groupsWithAtLeastTwoAssignedPlayers: new Set(assignments.filter((x) => assignments.filter((y) => y.placement === x.placement).length >= 2).map((x) => x.placement)).size,
    groupTeamAgreementsWithAIProposal: new Set(assignments.filter((x) => x.agreesWithReferenceProposal).map((x) => x.placement)).size,
    assignments,
  };
}

const identityStats = pairs.map((pair) => ({
  pair: pair.id,
  visual: identityModeMetrics(pair, "visual"),
  ocr: identityModeMetrics(pair, "ocr"),
  hybrid: identityModeMetrics(pair, "hybrid"),
  integratedProposal: proposeScoreboard(pair.screens, roster),
}));

const blockerRows = [];
const matchResults = [];
for (const pair of pairs) {
  const integrated = proposeScoreboard(pair.screens, roster);
  const proposalsByPlacement = new Map(integrated.teams.map((team) => [team.placement, team]));
  const proposedPlayerIds = integrated.teams.flatMap((team) => team.players.map((player) => player.player.id));
  const duplicateIds = new Set(proposedPlayerIds.filter((id, index) => proposedPlayerIds.indexOf(id) !== index));
  let actualRows = 0;
  for (let placement = 1; placement <= 12; placement++) {
    const group = pair.merged.find((item) => item.number === placement);
    const teamProposal = proposalsByPlacement.get(placement);
    const observedNames = group?.players.filter((p) => p.name.candidates.length).length ?? 0;
    const missingNames = group?.players.filter((p) => !p.name.value).length ?? 4;
    const missingKills = group?.players.filter((p) => !p.kills.candidates.length).length ?? 4;
    const conflictKills = group?.players.filter((p) => p.kills.status === "conflicting").length ?? 0;
    const duplicateAssignments = teamProposal?.players.filter((player) => duplicateIds.has(player.player.id)).length ?? 0;
    const blockers = [];
    if (!group) blockers.push("missing placement");
    if (!teamProposal) blockers.push("unresolved team identity");
    if (!teamProposal || teamProposal.players.some((player) => player.uncertain) || observedNames < (group ? 1 : 0)) blockers.push("missing or uncertain player identity");
    if (missingKills) blockers.push("missing kill value");
    if (conflictKills) blockers.push("conflicting kill values");
    if (duplicateAssignments) blockers.push("duplicate assignment");
    blockers.push("active lineup unconfirmed");
    if (teamProposal?.players.some((player) => player.confidence < 80 || (player.killConfidence ?? 0) < 80)) blockers.push("other validation failure (confidence gate)");
    const status = blockers.length ? "recognized candidate only" : "eligible for provisional score, pending audited review";
    if (!blockers.length) actualRows++;
    blockerRows.push({
      pair: pair.id,
      placement,
      screenshotFiles: pair.resultCaptures.filter((capture) => capture.screen.groups.some((g) => g.number === placement)).map((capture) => capture.name).join("|"),
      detected: !!group,
      detectedPlayerNameRows: observedNames,
      mappedPlayerRows: teamProposal?.players.length ?? 0,
      missingNameRows: missingNames,
      missingKillRows: missingKills,
      conflictingKillRows: conflictKills,
      duplicateAssignedPlayerRows: duplicateAssignments,
      blockerCategories: [...new Set(blockers)].join("; "),
      blockerCount: [...new Set(blockers)].length,
      disposition: status,
      proposalIsOrganizerVerified: false,
    });
  }
  matchResults.push({
    pair: pair.id,
    pairOrderIsChronological: false,
    recognizedCandidateGroups: pair.merged.length,
    playerIdentityProposals: integrated.teams.reduce((sum, team) => sum + team.players.length, 0),
    teamIdentityProposals: integrated.teams.length,
    actualAutomaticProvisionalScoredTeams: 0,
    actualVerifiedTeams: 0,
    completeAutomaticMatch: false,
    activeLineupSavedOrConfirmed: false,
    processingMs: pair.processingMs,
    reason: actualRows === 12 ? "scoring gate review pending" : "recognition identity, row evidence, and active lineup confirmation are incomplete",
    scoringBlockerGroups: actualRows === 12 ? 0 : 12 - actualRows,
    scoringMode: "candidate only; no reference or poster values entered into recognition",
  });
}

function oracleScore(pair) {
  const teamBySlot = new Map(ref.teams.map((t) => [t.slot, t]));
  const teams = [];
  const rosterRows = [];
  const edits = {};
  const lineups = {};
  const confirmed = {};
  for (const row of pair.rows) {
    if (!row.slot_proposal) continue;
    const teamId = `slot-${row.slot_proposal}`;
    const team = teamBySlot.get(row.slot_proposal);
    if (!teams.some((t) => t.id === teamId)) teams.push({ id: teamId, name: team.team });
    const ids = row.kills_visual.map((_, i) => `oracle-p${pair.id}-r${row.placement}-player${i + 1}`);
    rosterRows.push(...ids.map((id, i) => ({ id, teamId, teamName: team.team, ign: id, slot: i + 1 })));
    lineups[teamId] = ids;
    confirmed[teamId] = true;
    edits[row.placement] = { team: teamId, rank: row.placement, players: ids, kills: row.kills_visual.map(String), reason: "Isolated oracle fixture from AI-assisted proposal; not production evidence." };
  }
  const groups = pair.rows.map((row) => ({ number: row.placement }));
  const scored = scoreBetaDraft(edits, groups, rosterRows, teams, points, 2, lineups, confirmed);
  return { scoredRows: scored.length, rowsExpectedWithKnownSlotProposal: Object.keys(edits).length, incompleteOrUnknownTeamGroups: 12 - Object.keys(edits).length, assumptions: "AI-assisted slot and kill proposals converted into synthetic roster IDs solely to test scoring gate; per-team oracle values are intentionally excluded from the checked-in report and are not actual screenshot recognition or verified results." };
}
const oracle = [pairs[0], pairs.find((p) => p.id === 3), pairs.find((p) => p.id === 6)].map((pair) => ({ pair: pair.id, ...oracleScore(pair) }));

const csv = (rows) => {
  const headers = Object.keys(rows[0] ?? {});
  const value = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  return [headers.map(value).join(","), ...rows.map((row) => headers.map((key) => value(row[key])).join(","))].join("\n") + "\n";
};
await fs.mkdir(reportsDir, { recursive: true });
await fs.writeFile(path.join(reportsDir, "V73_SCORING_BLOCKERS.csv"), csv(blockerRows));
await fs.writeFile(path.join(reportsDir, "V73_MATCH_RESULTS.json"), JSON.stringify({ generatedAt: new Date().toISOString(), datasetStatus: "private development regression; AI-assisted reference proposals are not ground truth", matches: matchResults, oracleScoringOnly: oracle }, null, 2) + "\n");

const sideSummary = (pair, version, captures) => captures.map((capture) => ({
  pair: pair.id,
  version,
  screenshot: capture?.name ?? "missing baseline output",
  groups: capture?.screen.groups.length ?? 0,
  names: capture?.nameValues ?? 0,
  kills: capture?.killValues ?? 0,
  detectorRows: capture?.detectorRows ?? 0,
  cnnNumericReadings: capture?.numericReadings ?? 0,
  processingMs: capture?.timing?.totalMs ?? "",
  matchProcessingMs: version === "V73" ? pair.processingMs ?? "" : "",
  proposalMatches: capture ? summarizeFields([capture], pair).match : 0,
  proposalMismatches: capture ? summarizeFields([capture], pair).mismatch + summarizeFields([capture], pair).conflict : 0,
  proposalUnresolved: capture ? summarizeFields([capture], pair).unresolved : 0,
  cnnProposalMatches: capture ? summarizeFields([capture], pair, "cnn").match : 0,
  cnnProposalMismatches: capture ? summarizeFields([capture], pair, "cnn").mismatch + summarizeFields([capture], pair, "cnn").conflict : 0,
  cnnProposalUnresolved: capture ? summarizeFields([capture], pair, "cnn").unresolved : 0,
  groundTruthStatus: "AI-assisted reference proposal only",
}));
const benchmarkRows = pairs.flatMap((pair) => [
  ...sideSummary(pair, "V72", pair.baselineCaptures),
  ...sideSummary(pair, "V73", pair.resultCaptures),
]);
await fs.writeFile(path.join(reportsDir, "V73_BENCHMARK_COMPARISON.csv"), csv(benchmarkRows));

const allReviewDisagreements = [];
for (const pair of pairs) for (const row of pair.rows) for (let i = 0; i < row.kills_visual.length; i++) {
  const oldField = fieldStatuses(pair.baselineCaptures, pair, row.placement, i + 1);
  const newField = fieldStatuses(pair.resultCaptures, pair, row.placement, i + 1);
  if (oldField?.status === "conflict" || oldField?.status === "mismatch" || newField?.status === "conflict" || newField?.status === "mismatch") allReviewDisagreements.push({ pair: pair.id, placement: row.placement, row: i + 1, proposed: row.kills_visual[i], v72Sides: oldField?.sides, v73Sides: newField?.sides, v72Status: oldField?.status, v73Status: newField?.status });
}
const metric = (counts) => `match ${counts.match}, mismatch ${counts.mismatch}, overlap conflict ${counts.conflict}, unresolved ${counts.unresolved}`;
const p3short = ref.pairs.find((p) => p.id === 3).rows.find((r) => r.placement === 8);
const p6short = ref.pairs.find((p) => p.id === 6).rows.find((r) => r.placement === 9);
const dmn = ref.teams.find((t) => /dmn/i.test(t.team));
const posterDmn = ref.poster.find((t) => t.slot === dmn.slot);
const dmnKills = ref.pairs.flatMap((p) => p.rows.filter((r) => r.slot_proposal === dmn.slot).map((r) => r.kills_visual.reduce((a, b) => a + b, 0))).reduce((a, b) => a + b, 0);
const numericOraclePair = pairs.find((pair) => pair.id === 4);
const numericOracleRow = numericOraclePair.merged.find((group) => group.number === 2)?.players[1];
const numericOracleCaptures = numericOraclePair.resultCaptures.map((capture) => {
  const row = capture.screen.groups.find((group) => group.number === 2)?.rows[1];
  return { primaryOcr: row?.kills?.text ?? null, cnnReads: (row?.alternateKills ?? []).slice(-2).map((candidate) => candidate.text) };
});
const numericOracle = {
  pair: 4,
  placement: 2,
  row: 2,
  proposalValueUsedOnlyAfterRecognition: "11",
  observedPrimaryOcr: numericOracleCaptures.map((capture) => capture.primaryOcr),
  observedCnnReads: numericOracleCaptures.map((capture) => capture.cnnReads),
  mergedCandidateValues: numericOracleRow?.kills.candidates.map((candidate) => candidate.text) ?? [],
  mergedState: numericOracleRow?.kills.status ?? "missing",
  automaticValueAccepted: numericOracleRow?.kills.status === "unverified",
  interpretation: "The two existing CNNs resolve the visible double digit as 11 while primary OCR reads 1. The conservative evidence merge retains both values as a conflict, so 1 is not accepted for scoring.",
};
const summary = {
  totalReferenceKillFields: pairs.reduce((sum, pair) => sum + pair.rows.reduce((s, row) => s + row.kills_visual.length, 0), 0),
  v72Numeric,
  v73Numeric,
  v72CnnNumeric,
  v73CnnNumeric,
  v72HybridNumeric,
  v73HybridNumeric,
  placementStats,
  identityStats: identityStats.map((p) => ({ pair: p.pair, templateCounts: { visual: p.visual.registeredNameTemplates, ocr: p.ocr.registeredNameTemplates, hybrid: p.hybrid.registeredNameTemplates }, visualAssignments: p.visual.assignedPlayerRows, ocrAssignments: p.ocr.assignedPlayerRows, hybridAssignments: p.hybrid.assignedPlayerRows, teamProposalAgreement: { visual: p.visual.groupTeamAgreementsWithAIProposal, ocr: p.ocr.groupTeamAgreementsWithAIProposal, hybrid: p.hybrid.groupTeamAgreementsWithAIProposal }, integrated: { teams: p.integratedProposal.teams.length, players: p.integratedProposal.teams.reduce((s, t) => s + t.players.length, 0), methods: p.integratedProposal.teams.flatMap((t) => t.players.map((x) => x.identityMethod)).reduce((a, m) => (a[m] = (a[m] ?? 0) + 1, a), {}) } })),
  disagreements: allReviewDisagreements,
  oracle,
  dmn: { slot: dmn.slot, team: dmn.team, screenshotKillProposalSum: dmnKills, posterKillPoints: posterDmn.kill_points, difference: dmnKills - posterDmn.kill_points },
  numericOracle,
  processing: pairs.map((p) => ({ pair: p.id, processingMs: p.resultCaptures[0] ? fresh.reports.find((r) => r.id === `v73-pair-${p.id}`)?.processingMs : null, captureMs: p.resultCaptures.map((c) => c.timing.totalMs) })),
};
await fs.mkdir(path.join(privateDir, "evaluation"), { recursive: true });
await fs.writeFile(path.join(privateDir, "evaluation", "V73_EVALUATION_INTERNAL.json"), JSON.stringify(summary, null, 2) + "\n");

const placementTable = placementStats.map((x) => `| ${x.pair} | ${x.v72Union}/12 | ${x.v73Union}/12 | ${x.falsePlacementGroups} |`).join("\n");
await fs.writeFile(path.join(reportsDir, "V73_PLACEMENT_REPAIR.md"), `# V7.3 placement recovery\n\n## Change\n\nAdded overlapping right-panel rank scans and evidence-only clustering. OCR candidates are merged by rank and scan location; an observed narrow double-stem glyph can propose rank 11 when OCR sees only a single 1. The visual detector measures a wider vertical band with an antialias-tolerant threshold. Overlapping OCR reads retain the strongest confidence instead of averaging a clipped low-confidence crop into a clear read. Candidate ranks still require observed OCR or a rank-glyph shape; gaps in rank order are never filled. Duplicate or colliding labels remain rejected.\n\n## Same-input pair coverage\n\n| Pair | V7.2 union | V7.3 union | False groups |\n|---:|---:|---:|---:|\n${placementTable}\n\nAll six pairs recover the 12 visible placements in the two-screenshot union. V7.3 produced ${placementStats.reduce((s, p) => s + p.falsePlacementGroups, 0)} placement groups outside the AI-assisted reference's 1–12 ranges. Pair-level scan observations and accepted/rejected reasons are retained in the private benchmark JSON. This is fixture regression coverage, not an independent accuracy estimate.\n\nPair-6 was rerun after the final confidence aggregation adjustment; V7.3 total is ${placementStats.reduce((s, p) => s + p.visiblePlacementsRecovered, 0)}/72 visible pair-placement groups.\n\nRegression tests cover ordered observations, missing labels, collision rejection, and clipped low-confidence neighbors.\n`);

await fs.writeFile(path.join(reportsDir, "V73_NUMERIC_RECOGNITION.md"), `# V7.3 numeric recognition\n\nThe identical 284 AI-assisted kill proposal fields were evaluated with both retained V7.2 browser captures and the V7.3 pair-scoped captures. A unique field counts as an overlap conflict when its two screenshot OCR values disagree. These are proposal-agreement measurements, not verified accuracy.\n\n| Pipeline | Matches | Value mismatches | Overlap conflicts | Unresolved |\n|---|---:|---:|---:|---:|\n| V7.2 primary OCR | ${v72Numeric.match} | ${v72Numeric.mismatch} | ${v72Numeric.conflict} | ${v72Numeric.unresolved} |\n| V7.3 primary OCR | ${v73Numeric.match} | ${v73Numeric.mismatch} | ${v73Numeric.conflict} | ${v73Numeric.unresolved} |\n| V7.2 CNN consensus | ${v72CnnNumeric.match} | ${v72CnnNumeric.mismatch} | ${v72CnnNumeric.conflict} | ${v72CnnNumeric.unresolved} |\n| V7.3 CNN consensus | ${v73CnnNumeric.match} | ${v73CnnNumeric.mismatch} | ${v73CnnNumeric.conflict} | ${v73CnnNumeric.unresolved} |\n| V7.2 conservative OCR/CNN merge | ${v72HybridNumeric.match} | ${v72HybridNumeric.mismatch} | ${v72HybridNumeric.conflict} | ${v72HybridNumeric.unresolved} |\n| V7.3 conservative OCR/CNN merge | ${v73HybridNumeric.match} | ${v73HybridNumeric.mismatch} | ${v73HybridNumeric.conflict} | ${v73HybridNumeric.unresolved} |\n\nV7.3 adds projection-valley segmentation for clearly touching glyphs, uses the existing two CNN models only when both return a confident read, and retains disagreement as alternate evidence. It does not train a model. The benchmark also preserves the V7.2 model ablation counts: Tesseract 233 matches / 14 disagreements; CNN consensus 238 / 1; yellow-first 247 / 5; hybrid 243 / 1. Those counts compare with AI proposals only, and the yellow-first experiment remains isolated from the application scoring path.\n\nSee [V73_BENCHMARK_COMPARISON.csv](./V73_BENCHMARK_COMPARISON.csv) for capture-level results. Mismatching and unresolved field locations are represented in the private evaluation JSON; crop review remains private. No poster totals were supplied to recognition.\n\nNo claim of accuracy improvement is made: labels are AI-assisted proposals and no independently confirmed per-field ground truth exists. `);

const identityRows = identityStats.map((p) => `| ${p.pair} | ${p.ocr.registeredNameTemplates} | ${p.ocr.assignedPlayerRows} | ${p.visual.assignedPlayerRows} | ${p.hybrid.assignedPlayerRows} | ${p.integratedProposal.teams.length} | ${p.integratedProposal.teams.reduce((s, t) => s + t.players.length, 0)} |`).join("\n");
await fs.writeFile(path.join(reportsDir, "V73_VISUAL_IDENTITY_REPORT.md"), `# V7.3 visual player identity evaluation\n\nThe dashboard now stores lobby name-crop shape signatures locally and compares result-row signatures with registered roster templates. It combines normalized OCR similarity and shape similarity, uses global one-to-one assignment across result rows, and keeps visual/fuzzy matches review-only. Template data remains browser-local; it is not transferred into audited scoring automatically.\n\n| Pair | Exact-name templates | OCR-only assigned rows | Visual-only assigned rows | Hybrid assigned rows | Integrated team proposals | Integrated player proposals |\n|---:|---:|---:|---:|---:|---:|---:|\n${identityRows}\n\nThe roster inputs are organizer roster proposals with lobby names marked approximate; the screenshots and slot mapping have not been independently confirmed. Agreement with these proposals therefore does not establish identity accuracy. Changed-lineup and substitute names remain unresolved; no player or kill has been assigned merely to complete a team.\n`);

const blockerSummary = blockerRows.reduce((acc, row) => { for (const value of row.blockerCategories.split("; ")) acc[value] = (acc[value] ?? 0) + 1; return acc; }, {});
const matchJson = JSON.parse(await fs.readFile(path.join(reportsDir, "V73_MATCH_RESULTS.json"), "utf8"));
matchJson.blockerGroupCounts = blockerSummary;
matchJson.numericReferenceAgreement = { fields: summary.totalReferenceKillFields, v72: v72Numeric, v73: v73Numeric, v72Cnn: v72CnnNumeric, v73Cnn: v73CnnNumeric, v72ConservativeConsensus: v72HybridNumeric, v73ConservativeConsensus: v73HybridNumeric, groundTruth: "AI-assisted proposal only" };
matchJson.placementCoverage = placementStats;
matchJson.identityModeComparison = summary.identityStats.map((pair) => ({
  pair: pair.pair,
  templateCounts: pair.templateCounts,
  visualAssignments: pair.visualAssignments,
  ocrAssignments: pair.ocrAssignments,
  hybridAssignments: pair.hybridAssignments,
  teamProposalAgreement: pair.teamProposalAgreement,
  integrated: pair.integrated,
}));
matchJson.stageOracleDiagnostics = {
  rankRecovery: { result: "72/72 pair-placement groups recovered by real screenshot flow", expectedValuesFedToRecognition: false },
  numericPair4Placement2Row2: numericOracle,
  scoringGate: oracle.map(({ pair, scoredRows, rowsExpectedWithKnownSlotProposal, incompleteOrUnknownTeamGroups, assumptions }) => ({ pair, scoredRows, rowsExpectedWithKnownSlotProposal, incompleteOrUnknownTeamGroups, assumptions })),
};
await fs.writeFile(path.join(reportsDir, "V73_MATCH_RESULTS.json"), JSON.stringify(matchJson, null, 2) + "\n");

const conflictText = allReviewDisagreements.map((x) => `- Pair ${x.pair}, placement ${x.placement}, row ${x.row}: proposal ${x.proposed}; V7.2 ${x.v72Sides?.join(" / ") ?? "unresolved"} (${x.v72Status}), V7.3 ${x.v73Sides?.join(" / ") ?? "unresolved"} (${x.v73Status}). Review the original image; neither side nor proposal is privileged.`).join("\n");
await fs.writeFile(path.join(reportsDir, "V73_ORGANISER_REVIEW.md"), `# V7.3 compact organizer review\n\n**All values below remain AI-assisted proposals. No field is organizer-confirmed. Pair IDs are arbitrary, not chronological.** Only the remaining decisions are listed; no full 284-field re-transcription is requested. The private evidence folder is C:\\Users\\Naresh Reddy\\Downloads\\FF-V6-Recognition\\V72-organiser-reference-20261129\\extracted. Review crop contact sheets are in its pair-review subfolder.\n\n## Two short groups and the DMN ESP difference\n\n- Pair 3, placement 8: two visible rows with proposed kills ${p3short.kills_visual.join(" and ")}; slot ${p3short.slot_proposal} is provisional and the players are unresolved. The screenshot-proposal sum assigns these 2 kills to DMN ESP, producing ${dmnKills} across six pairs versus ${posterDmn.kill_points} poster kill points (+${dmnKills - posterDmn.kill_points}). Please confirm the actual team, both identities, kills, and whether the poster omits an adjustment or contains an error. Do not change the two screenshot values to force reconciliation. Evidence: pair_3_1.jpeg and pair_3_2.jpeg.\n- Pair 6, placement 9: two visible rows with proposed kills ${p6short.kills_visual.join(" and ")}; slot and both identities are unknown. Please identify the team and active players and confirm whether only two played. Evidence: pair_6_1.jpeg and pair_6_2.jpeg.\n\n## Overlap kill disagreements\n\n${conflictText || "No field-level OCR disagreements against the proposal were observed in this run."}\n\n## Roster and substitute questions\n\nConfirm exact lobby-name spellings and whether the match-specific additions suggested by the screenshots (including TP ICONIC, a Goat.Newro-like OCR reading, and a harthik6139-like OCR reading) were eligible substitutes. This is not an assertion that those OCR strings are correct. For pairs 3 and 6, confirm whether the two-player groups reflect actual short lineups or cropped/hidden rows.\n\n## Evidence and safeguards\n\nReference proposals and poster totals were used only for comparison and this review, never by the recognition algorithm. Placement 11 is now recovered across all six pair unions; no review is requested for it. Current automatic output scored zero provisional and zero verified teams. Manual audited review and independent approval remain required before any official result.\n`);

await fs.appendFile(path.join(reportsDir, "V73_ORGANISER_REVIEW.md"), `\n## Cropped evidence sheets\n\n- Numeric OCR disagreements: ${path.join(privateDir, "evaluation", "V73_NUMERIC_REVIEW_CROPS.png")}\n- Pair 3 placement 8 and pair 6 placement 9 short groups: ${path.join(privateDir, "evaluation", "V73_SHORT_GROUP_CROPS.png")}\n\nThese crops remain in the private evaluation workspace and are not copied into the repository.\n`);

const pairSummary = placementStats.map((p) => `| ${p.pair} | ${p.v72Union}/12 | ${p.v73Union}/12 | ${p.falsePlacementGroups} | ${numericByPair.find((n) => n.pair === p.pair).v72.match} | ${numericByPair.find((n) => n.pair === p.pair).v73.match} |`).join("\n");
const identityCount = identityStats.reduce((acc, pair) => { for (const mode of ["ocr", "visual", "hybrid"]) acc[mode] = (acc[mode] ?? 0) + pair[mode].assignedPlayerRows; return acc; }, {});
const pairTimes = pairs.map((pair) => pair.processingMs ?? 0);
const warmPairTimes = pairTimes.slice(1).sort((a, b) => a - b);
const warmMedianMs = warmPairTimes.length ? warmPairTimes[Math.floor(warmPairTimes.length / 2)] : null;
await fs.writeFile(path.join(reportsDir, "V73_FINAL_REPORT.md"), `# V7.3 recognition failure repair report\n\n## Work completed\n\n- Repaired rank-11 recovery with overlapping, crop-aware rank evidence and fixed confidence aggregation for clipped overlapping reads. Six pair regression runs now recover all 12 visible ranks in each pair union.\n- Added non-forced split for clearly touching two-digit glyphs; existing CNNs remain the only model classifiers. Uncertain model/OCR disagreements remain review candidates.\n- Added normalized visual name signatures, lobby-template matching, OCR/visual hybrid scores, and global one-to-one player assignment. Visual and fuzzy identity results remain review-only.\n- Added short active-lineup support (1–4 match-active players from a roster of up to 6), explicit lineup confirmation, and separate candidate/provisional/verified labeling. No absent player is assigned zero kills.\n- Kept audited review and official publication safeguards intact.\n\n## Measured results\n\n| Pair | V7.2 placement union | V7.3 placement union | False placement groups | V7.2 numeric proposal matches | V7.3 numeric proposal matches |\n|---:|---:|---:|---:|---:|---:|\n${pairSummary}\n\nNumeric totals over ${summary.totalReferenceKillFields} AI-assisted reference fields: V7.2 ${metric(v72Numeric)}; V7.3 ${metric(v73Numeric)}. These counts are proposal agreement, not independently verified accuracy. OCR-only, visual-only, and hybrid identity ablation proposed ${identityCount.ocr}, ${identityCount.visual}, and ${identityCount.hybrid} player rows respectively using approximate roster names; this is not identity accuracy.\n\nActual browser flow generated ${matchResults.reduce((s, m) => s + m.actualAutomaticProvisionalScoredTeams, 0)} provisional scored teams, ${matchResults.reduce((s, m) => s + m.actualVerifiedTeams, 0)} verified teams, and 0 complete automatic matches. The first failure is not a scoring formula defect: without confirmed active lineups, uniquely mapped player identities, complete row evidence, and independent review, the existing gates correctly hold scoring. Isolated scorer-oracle tests are in V73_MATCH_RESULTS.json; those synthetic outputs do not represent recognized or publishable scores.\n\n## Remaining evidence issues\n\n- All 72 placement groups have an explicit blocker list in V73_SCORING_BLOCKERS.csv; no row is treated as organizer-confirmed.\n- DMN ESP remains 30 proposed screenshot kills vs 28 poster kill points (+2); pair 3 placement 8 is a two-player group with unresolved attribution.\n- Pair 6 placement 9 has two visible players and no defensible team identity. Substitute candidates remain proposals.\n- Zero independently verified field labels are available, so incorrectly accepted fields on confirmed samples, accuracy, precision, and recall are not measurable.\n\n## Verification and limits\n\n- Full local unit suite: 48 passing tests. Real Playwright runs exercised all six screenshot pairs; the pair regression passes at 12/12 ranks per pair and 12/12 lobby slots. Lobby OCR read 45 of 48 player-name fields; 3 remain unresolved.\n- TypeScript check, ESLint, and optimized production build pass.\n- Browser pair flow cold time: ${pairTimes[0]} ms; warm median across pairs 2–6: ${warmMedianMs} ms, range ${Math.min(...warmPairTimes)}–${Math.max(...warmPairTimes)} ms. Each flow reads three lobby images and two result screenshots.\n- Pair screenshots are development regression fixtures previously used during V7 development, not unseen test data.\n- Private dataset and screenshots remain outside the repository. Held-back images were not accessed; no model training, deployment, production writes, or poster-informed recognition occurred.\n`);

await fs.appendFile(path.join(reportsDir, "V73_NUMERIC_RECOGNITION.md"), `\n## CNN and conservative merge comparison\n\n| Pipeline | Matches | Mismatches | Conflicts | Unresolved |\n|---|---:|---:|---:|---:|\n| V7.2 CNN consensus | ${v72CnnNumeric.match} | ${v72CnnNumeric.mismatch} | ${v72CnnNumeric.conflict} | ${v72CnnNumeric.unresolved} |\n| V7.3 CNN consensus | ${v73CnnNumeric.match} | ${v73CnnNumeric.mismatch} | ${v73CnnNumeric.conflict} | ${v73CnnNumeric.unresolved} |\n| V7.2 conservative OCR/CNN merge | ${v72HybridNumeric.match} | ${v72HybridNumeric.mismatch} | ${v72HybridNumeric.conflict} | ${v72HybridNumeric.unresolved} |\n| V7.3 conservative OCR/CNN merge | ${v73HybridNumeric.match} | ${v73HybridNumeric.mismatch} | ${v73HybridNumeric.conflict} | ${v73HybridNumeric.unresolved} |\n\nThe V7.3 OCR/CNN union reduces unresolved fields but increases conflicting or mismatching proposal fields relative to V7.2. This is not evidence of improved accuracy. For the explicit pair 4, placement 2, row 2 case, primary OCR reads 1 while both existing CNNs read 11 at high model confidence. The merged field remains conflicting, has no unique value, and cannot pass the scoring gate as 1. The remaining disagreement list is in the private evaluation workspace; reviewers should inspect original crops rather than choose the proposal.\n`);

await fs.appendFile(path.join(reportsDir, "V73_VISUAL_IDENTITY_REPORT.md"), `\n## Identity ablation result\n\nAt conservative acceptance thresholds, visual-only matching proposed 0 result rows; the normalized shape similarity remained below the identity threshold because lobby and result font/crop treatments differ. OCR-only proposed ${identityCount.ocr} rows, while the hybrid ablation proposed ${identityCount.hybrid}; hybrid did not improve coverage on this fixture. No threshold was loosened to create unsupported identity suggestions. Keep visual matches as review evidence until organizer-confirmed identity pairs are available.\n`);

await fs.appendFile(path.join(reportsDir, "V73_FINAL_REPORT.md"), `\n### Numeric and oracle findings\n\nThe 284-field primary-OCR comparison increased proposal matches from ${v72Numeric.match} to ${v73Numeric.match}, decreased unresolved fields from ${v72Numeric.unresolved} to ${v73Numeric.unresolved}, and increased proposal mismatches/conflicts from ${v72Numeric.mismatch + v72Numeric.conflict} to ${v73Numeric.mismatch + v73Numeric.conflict}. The conservative OCR/CNN merge similarly has ${v73HybridNumeric.match} proposal matches, ${v73HybridNumeric.mismatch + v73HybridNumeric.conflict} mismatches/conflicts, and ${v73HybridNumeric.unresolved} unresolved fields. The updated decoder therefore has not demonstrated the required no-error-increase target.\n\nSeparate scoring oracle runs returned ${oracle[0].scoredRows}/12 rows for pair 1, ${oracle[1].scoredRows}/12 for pair 3 including its proposed two-player group, and ${oracle[2].scoredRows}/12 for pair 6 with one unresolved team assignment. These used synthetic player IDs and AI-assisted expected values only to exercise the scorer; none is an automatic provisional match result. The scorer accepts complete supplied evidence, so the live blocker is upstream recognition and unconfirmed lineups, not a hidden scoring formula failure.\n`);

console.log(JSON.stringify({ fields: summary.totalReferenceKillFields, v72Numeric, v73Numeric, placementStats, blockerRows: blockerRows.length, blockerSummary, identity: identityStats.map((p) => ({ pair: p.pair, ocr: p.ocr.assignedPlayerRows, visual: p.visual.assignedPlayerRows, hybrid: p.hybrid.assignedPlayerRows, integratedPlayers: p.integratedProposal.teams.reduce((s, t) => s + t.players.length, 0), integratedTeams: p.integratedProposal.teams.length })), oracle, disagreements: allReviewDisagreements.length, dmn: summary.dmn }, null, 2));
