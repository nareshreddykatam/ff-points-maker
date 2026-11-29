import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import {
  buildPartitionMap,
  requireDevelopmentScrim,
} from "./benchmark-splits.mjs";

const [manifestPath] = process.argv.slice(2);
assert.ok(manifestPath, "Pass a private browser benchmark manifest.");
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const base = path.dirname(path.resolve(manifestPath));
const target = new URL(manifest.url);
assert.equal(target.protocol, "http:", "Use the local loopback app only.");
assert.equal(target.hostname, "127.0.0.1", "Use the local loopback app only.");
assert.ok(
  manifest.output,
  "Write complete evidence only to a private output path.",
);

const partitionFile = path.resolve(base, manifest.partitionManifest);
const partition = JSON.parse(await fs.readFile(partitionFile, "utf8"));
const partitionByScrim = buildPartitionMap(partition);

const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE,
  channel: "chrome",
});
const reports = [];
try {
  for (const dataset of manifest.datasets ?? []) {
    const { id: scrimId, partition: split } = requireDevelopmentScrim(
      partitionByScrim,
      dataset.scrimId,
      dataset.partition,
    );

    const folder = path.resolve(base, dataset.folder ?? ".");
    const files = (list, label) => {
      assert.ok(
        Array.isArray(list) && list.length > 0,
        `${label} needs images.`,
      );
      assert.ok(
        list.length <= 6,
        `${label} supports at most six images per browser run.`,
      );
      return list.map((file) => path.resolve(folder, file));
    };
    const lobbyFiles = files(dataset.lobby, "Lobby");
    const resultFiles = files(dataset.result, "Results");
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    const nonReadRequests = [];
    page.on("request", (request) => {
      if (!new Set(["GET", "HEAD"]).has(request.method()))
        nonReadRequests.push({ method: request.method(), url: request.url() });
    });
    await page.goto(
      new URL(
        `/workspace/scrims/${encodeURIComponent(dataset.eventId)}?match=${dataset.match ?? 1}`,
        target,
      ).href,
    );
    await page.getByText("AI Recognition Beta", { exact: true }).click();
    const fileInput = page
      .locator("label")
      .filter({ hasText: "Select or drop original screenshots" })
      .locator('input[type="file"]');

    async function recognize(kind, selectedFiles) {
      await page.getByLabel("Screenshot type").selectOption(kind);
      await fileInput.setInputFiles(selectedFiles);
      await page.getByRole("button", { name: /^Run recognition/ }).click();
      await page
        .getByText("Recognition finished. Review the evidence.", {
          exact: true,
        })
        .waitFor({ timeout: 900_000 });
      await page
        .getByRole("button", { name: "Save local draft", exact: true })
        .click();
      await page
        .getByText("Draft saved on this browser.", { exact: true })
        .waitFor();
      const drafts = await page.evaluate(() =>
        Object.keys(localStorage)
          .filter((key) => key.startsWith("ff.ai-beta.v1."))
          .map((key) => ({ key, value: localStorage.getItem(key) })),
      );
      const draft = drafts.find((entry) => {
        try {
          return Array.isArray(JSON.parse(entry.value ?? "").captures);
        } catch {
          return false;
        }
      });
      if (!draft?.value)
        throw Error("Local recognition evidence was not saved.");
      return JSON.parse(draft.value);
    }

    const started = performance.now();
    const lobby = await recognize("lobby", lobbyFiles);
    const result = await recognize("result", resultFiles);
    const recognitionSummary = await page
      .locator("p")
      .filter({ hasText: /proposed teams/ })
      .last()
      .innerText()
      .catch(() => "");
    const processingMs = Math.round(performance.now() - started);
    await page.close();
    if (nonReadRequests.length)
      throw Error(
        "Benchmark attempted a non-read browser request; aborting export.",
      );

    const report = {
      id: dataset.id,
      scrimId,
      partition: split,
      eventId: dataset.eventId,
      match: dataset.match ?? 1,
      processingMs,
      recognitionSummary,
      captures: [...lobby.captures, ...result.captures].map((capture) => ({
        name: capture.name,
        sha256: capture.hash,
        kind: capture.screen.kind,
        groups: capture.screen.groups.length,
        candidateRowSlots: capture.screen.groups.length * 4,
        nameValues: capture.screen.groups.reduce(
          (count, group) => count + group.rows.filter((row) => row.name).length,
          0,
        ),
        nameCandidates: capture.screen.groups.reduce(
          (count, group) =>
            count +
            group.rows.reduce(
              (sum, row) =>
                sum + Number(!!row.name) + (row.alternateNames?.length ?? 0),
              0,
            ),
          0,
        ),
        killValues: capture.screen.groups.reduce(
          (count, group) =>
            count + group.rows.filter((row) => row.kills).length,
          0,
        ),
        killAlternates: capture.screen.groups.reduce(
          (count, group) =>
            count +
            group.rows.reduce(
              (sum, row) => sum + (row.alternateKills?.length ?? 0),
              0,
            ),
          0,
        ),
        detectorRows: capture.detectorRows,
        numericReadings: capture.numericReadings,
        timing: capture.timing,
        screen: capture.screen,
      })),
      safety: {
        originalsTransferred: false,
        databaseWrites: false,
        productionMessagesPublished: false,
      },
    };

    // Expected answers are intentionally loaded only after recognition finishes.
    if (dataset.groundTruth) {
      const truth = JSON.parse(
        await fs.readFile(path.resolve(folder, dataset.groundTruth), "utf8"),
      );
      report.groundTruthFields = (truth.fields ?? []).map((field) => {
        const collection =
          field.kind === "slot" || field.kind === "lobbyName" ? lobby : result;
        const capture = collection.captures[(field.capture ?? 1) - 1];
        const group = capture?.screen.groups.find(
          (item) => item.number === field.number,
        );
        const row = group?.rows[(field.position ?? 1) - 1];
        const actual =
          field.kind === "slot"
            ? group?.number
            : field.kind === "placement"
              ? group?.number
              : field.kind === "kills"
                ? row?.kills?.text
                : field.kind === "lobbyName"
                  ? (row?.name?.text ?? row?.alternateNames?.[0]?.text)
                  : field.kind === "name"
                    ? row?.name?.text
                    : undefined;
        return {
          id: field.id,
          kind: field.kind,
          provenance: field.provenance ?? "missing",
          expected: field.expected,
          actual,
          status:
            field.expected === undefined || field.expected === null
              ? "missing"
              : actual === undefined
                ? "unresolved"
                : String(actual) === String(field.expected)
                  ? "match"
                  : "mismatch",
          automaticallyAccepted: false,
        };
      });
    }
    reports.push(report);
  }
} finally {
  await browser.close();
}

const output = JSON.stringify(
  { generatedAt: new Date().toISOString(), reports },
  null,
  2,
);
await fs.writeFile(path.resolve(base, manifest.output), output + "\n");
console.log(
  JSON.stringify(
    reports.map((report) => ({
      id: report.id,
      scrimId: report.scrimId,
      partition: report.partition,
      processingMs: report.processingMs,
      captures: report.captures.map((capture) => ({
        name: capture.name,
        kind: capture.kind,
        groups: capture.groups,
        nameValues: capture.nameValues,
        killValues: capture.killValues,
        detectorRows: capture.detectorRows,
        numericReadings: capture.numericReadings,
        timing: capture.timing,
      })),
    })),
  ),
);
