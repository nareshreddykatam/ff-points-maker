import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import {
  mergeScreenGroups,
  compareEliminationShapes,
  compareResults,
} from "../src/lib/events/layout-evidence.ts";

const [manifestPath, priorPath] = process.argv.slice(2);
if (!manifestPath)
  throw new Error("Pass the path of a private benchmark manifest.");
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const base = path.dirname(path.resolve(manifestPath));
const target = new URL(manifest.url);
if (target.protocol !== "http:" || target.hostname !== "127.0.0.1")
  throw new Error("Run benchmarks against the loopback application.");
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE,
  channel: "chrome",
});
const reports = [];
try {
  for (const dataset of manifest.datasets) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 900 },
    });
    await page.addInitScript(() => {
      const original = URL.createObjectURL;
      URL.createObjectURL = (blob) => {
        if (blob.type === "application/json")
          window.benchmarkRead = blob.text();
        return original.call(URL, blob);
      };
    });
    await page.goto(target.href);
    const read = async (kind, files) => {
      const title =
        kind === "lobby"
          ? "Read lobby screenshot slots"
          : "Compare scoreboard crops for one match";
      await page.getByText(title, { exact: true }).click();
      const control = page.getByLabel(
        kind === "lobby"
          ? "Lobby screenshots"
          : "Scoreboards for the same match",
      );
      const review = control.locator("../..");
      await control.setInputFiles(
        files.map((file) => path.resolve(base, file)),
      );
      await review
        .getByRole("status")
        .filter({ hasText: "Recognition complete" })
        .waitFor({ timeout: 180_000 });
      await review
        .getByRole("button", { name: "Export recognition evidence" })
        .click();
      return JSON.parse(await page.evaluate(() => window.benchmarkRead));
    };
    const lobby = await read("lobby", dataset.lobby);
    const result = await read("result", dataset.result);
    const mergedLobby = mergeScreenGroups(lobby, "lobby");
    const scoreboards = result.map((screen) =>
      mergeScreenGroups([screen], "result"),
    );
    const observed = (field) => {
      if (field.kind === "slot")
        return {
          value: mergedLobby.find((group) => group.number === field.number)
            ?.number,
        };
      if (field.kind === "pair") {
        const [a, b] = field.captures.map((index) => result[index - 1]);
        const shape = compareEliminationShapes(a, b);
        return {
          value: shape
            ? shape.comparable >= 15 &&
              shape.close >= Math.max(13, Math.ceil(shape.comparable * 0.8))
            : compareResults(a, b).supportingGroups >= 2,
        };
      }
      const groups =
        field.kind === "lobbyName"
          ? mergedLobby
          : scoreboards[field.capture - 1];
      const group = groups?.find((group) => group.number === field.number);
      if (field.kind === "placement") return { value: group?.number };
      const player = group?.players[field.position - 1];
      const evidence = field.kind === "kills" ? player?.kills : player?.name;
      return {
        value: evidence?.value?.text,
        uncertain: evidence?.status === "conflicting",
      };
    };
    const fields = dataset.fields.map((field) => {
      const { value, uncertain } = observed(field);
      return {
        id: field.id,
        kind: field.kind,
        expected: field.expected,
        actual: value,
        status:
          field.expected === null
            ? "unannotated"
            : uncertain
              ? "uncertain"
              : value === undefined
                ? "missing"
                : String(value) === String(field.expected)
                  ? "correct"
                  : "incorrect",
      };
    });
    reports.push({
      id: dataset.id,
      slots: dataset.slots,
      fields,
      manualCorrections: dataset.manualCorrections ?? [],
    });
    await page.close();
  }
} finally {
  await browser.close();
}
if (priorPath) {
  const prior = JSON.parse(await fs.readFile(priorPath, "utf8"));
  for (const report of reports) {
    const old = new Map(
      prior
        .find((item) => item.id === report.id)
        ?.fields.map((field) => [field.id, field.status]),
    );
    report.regressions = report.fields
      .filter(
        (field) =>
          old.get(field.id) === "correct" && field.status !== "correct",
      )
      .map((field) => field.id);
  }
}
const output = JSON.stringify(reports, null, 2);
if (manifest.output)
  await fs.writeFile(path.resolve(base, manifest.output), output + "\n");
else console.log(output);
