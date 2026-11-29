import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const [datasetRoot, outputPath] = process.argv.slice(2);
const eventId = process.env.FF_V74_TEST_EVENT_ID;
assert.ok(datasetRoot && outputPath && eventId, "Usage: benchmark-v74-browser.mjs <private-dataset-root> <private-output.json> with FF_V74_TEST_EVENT_ID set");
assert.match(eventId, /^[0-9a-f-]{36}$/i, "Use an existing isolated-workspace scrim ID.");
const root = path.resolve(datasetRoot);
const output = path.resolve(outputPath);
const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3002";
assert.equal(new URL(origin).hostname, "127.0.0.1", "Browser runs must remain local.");
assert.equal(process.env.FF_SHARED_WORKSPACE, "1", "Use the isolated shared test workspace.");

const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE,
  channel: "chrome",
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  extraHTTPHeaders: { "x-ff-shared-workspace": "1" },
});
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const nonReadRequests = [];
const progress = (message) => console.log(`PROGRESS ${new Date().toISOString()} ${message}`);
page.on("request", (request) => {
  if (!["GET", "HEAD"].includes(request.method()))
    nonReadRequests.push({ method: request.method(), url: request.url() });
});

async function startRecognition(kind, files) {
  progress(`${kind}: selecting ${files.length} screenshot(s)`);
  await page.getByLabel("Screenshot type").selectOption(kind);
  const input = page
    .locator("label")
    .filter({ hasText: "Select or drop original screenshots" })
    .locator('input[type="file"]');
  await input.setInputFiles(files);
  const started = performance.now();
  progress(`${kind}: running recognition`);
  await page.getByRole("button", { name: /^Run recognition/ }).click();
  await page
    .getByText("Recognition finished. Review the evidence.", { exact: true })
    .waitFor({ timeout: 900_000 });
  const elapsedMs = Math.round(performance.now() - started);
  progress(`${kind}: recognition finished in ${elapsedMs}ms`);
  await page.getByRole("button", { name: "Save local draft", exact: true }).click();
  await page.getByText("Draft saved on this browser.", { exact: true }).waitFor();
  progress(`${kind}: local draft saved`);
  const draft = await page.evaluate(() => {
        const entries = Object.keys(localStorage)
          .filter((key) => key.startsWith("ff.ai-beta.v1."))
          .flatMap((key) => {
            try {
              const value = JSON.parse(localStorage.getItem(key) ?? "");
              return Array.isArray(value.captures) ? [{ key, value }] : [];
            } catch {
              return [];
            }
          })
          .sort((a, b) => (b.value.savedAt ?? "").localeCompare(a.value.savedAt ?? ""));
        return entries[0]?.value ?? null;
      });
  assert.ok(draft, "Local recognition draft was not saved.");
  if (kind === "result") assert.ok(Array.isArray(draft.captures));
  return { elapsedMs, draft };
}

const lobbyFiles = [
  "lobby_01_04.jpeg",
  "lobby_05_08.jpeg",
  "lobby_09_12.jpeg",
].map((file) => path.join(root, "extracted", file));
const results = [];
let registrationMs = 0;
try {
  for (let pair = 1; pair <= 6; pair++) {
    progress(`pair ${pair}: opening local scrim`);
    const response = await page.goto(
      origin + "/workspace/scrims/" + eventId + "?match=" + pair,
      { waitUntil: "commit", timeout: 60_000 },
    );
    progress(`pair ${pair}: document committed with HTTP ${response?.status()}`);
    await page
      .waitForLoadState("domcontentloaded", { timeout: 30_000 })
      .catch(() => progress(`pair ${pair}: DOM readiness timed out; continuing`));
    await page.getByText("AI Recognition Beta", { exact: true }).click();
    progress(`pair ${pair}: recognition panel open`);
    let lobbyScreens = [];
    if (pair === 1) {
      const registration = await startRecognition("lobby", lobbyFiles);
      registrationMs = registration.elapsedMs;
      lobbyScreens = registration.draft.captures.map((capture) => capture.screen);
    } else {
      await page
        .locator("summary")
        .filter({
          hasText: "Match lineups · select the active players for each team",
        })
        .click();
      await page
        .getByText(/Registered roster evidence reused from this browser/)
        .waitFor({ timeout: 30000 });
      progress(`pair ${pair}: roster cache reused`);
    }
    const pairStart = performance.now();
    const files = [
      path.join(root, "extracted", "pair_" + pair + "_1.jpeg"),
      path.join(root, "extracted", "pair_" + pair + "_2.jpeg"),
    ];
    const recognition = await startRecognition("result", files);
    const visibleSummary = await page
      .locator("p")
      .filter({ hasText: /proposed teams/ })
      .last()
      .innerText()
      .catch(() => "");
    results.push({
      pair,
      match: pair,
      rosterCacheReused: pair > 1,
      resultRecognitionMs: recognition.elapsedMs,
      pageFlowMs: Math.round(performance.now() - pairStart),
      summary: visibleSummary,
      ...(pair === 1 ? { lobbyScreens } : {}),
      captures: recognition.draft.captures.map((capture) => ({
        name: capture.name,
        sha256: capture.hash,
        kind: capture.screen.kind,
        timing: capture.timing,
        screen: capture.screen,
      })),
    });
    progress(`pair ${pair}: result captured`);
    if (nonReadRequests.length)
      throw Error("A non-read network request was observed; stopping before exporting results.");
  }
} finally {
  await context.close();
  await browser.close();
}

await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(
  output,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      source: "Real screenshot browser regression fixtures previously used during V7 development.",
      rosterRegistrationMs: registrationMs,
      matches: results,
      nonReadRequests,
      safety: {
        originalsTransferred: false,
        databaseWrites: false,
        productionMessagesPublished: false,
      },
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify(
    {
      output,
      rosterRegistrationMs: registrationMs,
      matches: results.map((match) => ({
        pair: match.pair,
        rosterCacheReused: match.rosterCacheReused,
        resultRecognitionMs: match.resultRecognitionMs,
        pageFlowMs: match.pageFlowMs,
        captures: match.captures.length,
      })),
      nonReadRequests,
    },
    null,
    2,
  ),
);
