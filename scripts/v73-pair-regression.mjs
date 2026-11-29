import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const [privateDir, benchmarkPath] = process.argv.slice(2);
assert.ok(privateDir && benchmarkPath, "Usage: v73-pair-regression.mjs <private-dir> <recognition_v73_pairs.json>");
const readJson = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
const reference = await readJson(path.join(privateDir, "extracted", "reference.json"));
const benchmark = await readJson(benchmarkPath);
assert.equal(benchmark.reports.length, 6, "Expected six pair-scoped screenshot regressions.");
const lobbyCaptures = benchmark.reports[0].captures.filter((capture) => capture.kind === "lobby");
assert.equal(lobbyCaptures.length, 3, "Expected three organiser lobby screenshots.");
const lobbySlots = new Set(lobbyCaptures.flatMap((capture) => capture.screen.groups.map((group) => group.number)));
assert.deepEqual([...lobbySlots].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1), "All twelve lobby team slots must be represented exactly by observed slot labels.");
const lobbyNameValues = lobbyCaptures.reduce((sum, capture) => sum + capture.screen.groups.reduce((count, group) => count + group.rows.filter((row) => row.name).length, 0), 0);
assert.equal(lobbyNameValues, 45, "The current OCR run should retain all 45 readable lobby-name fields and leave the three clipped/unresolved fields blank.");
const summaries = [];
for (const pair of reference.pairs) {
  const run = benchmark.reports.find((report) => report.id === `v73-pair-${pair.id}`);
  assert.ok(run, `Missing pair ${pair.id} browser run.`);
  const resultCaptures = run.captures.filter((capture) => capture.kind === "result");
  assert.equal(resultCaptures.length, 2, `Pair ${pair.id} must use both original screenshots.`);
  const union = new Set(resultCaptures.flatMap((capture) => capture.screen.groups.map((group) => group.number)));
  for (let placement = 1; placement <= 12; placement++)
    assert.ok(union.has(placement), `Pair ${pair.id} did not recover visible placement ${placement}.`);
  for (const capture of resultCaptures) {
    const expectedRanks = new Set(pair.rows.map((row) => row.placement));
    assert.ok(capture.screen.groups.every((group) => expectedRanks.has(group.number)), `Pair ${pair.id} ${capture.name} proposed an unobserved placement.`);
    const eleven = capture.screen.placementCandidates?.filter((candidate) => candidate.number === 11 && candidate.accepted) ?? [];
    if (capture.screen.groups.some((group) => group.number === 11))
      assert.ok(eleven.length || capture.screen.rankObservations?.some((observation) => observation.text === "11"), `Pair ${pair.id} ${capture.name} has rank 11 without retained rank evidence.`);
  }
  summaries.push({ pair: pair.id, screenshots: resultCaptures.map((capture) => capture.name), uniquePlacements: union.size, recovered: 12 });
}
console.log(JSON.stringify({ passed: true, lobby: { slots: lobbySlots.size, readableNames: lobbyNameValues, unresolvedNameRows: 48 - lobbyNameValues }, pairRegressions: summaries }, null, 2));
