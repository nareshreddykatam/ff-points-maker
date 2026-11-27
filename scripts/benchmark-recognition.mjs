import fs from "node:fs/promises";
import path from "node:path";
import { loadShadowDataset } from "./shadow-dataset.mjs";
import { compareShadowMatch } from "../src/lib/events/shadow-comparison.ts";
import { proposeScoreboard } from "../src/lib/events/scoreboard-proposals.ts";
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
  for (const config of manifest.datasets) {
    const folder = path.resolve(base, config.folder ?? ".");
    const annotations = config.groundTruth
      ? JSON.parse(
          await fs.readFile(path.resolve(folder, config.groundTruth), "utf8"),
        )
      : {};
    const dataset = config;
    const captures = async (value) => {
      const paths = Array.isArray(value)
        ? value.map((name) => path.resolve(folder, name))
        : (
            await fs.readdir(path.resolve(folder, value), {
              withFileTypes: true,
            })
          )
            .filter(
              (file) => file.isFile() && /\.(png|jpe?g|webp)$/i.test(file.name),
            )
            .map((file) => path.resolve(folder, value, file.name))
            .sort();
      if (!paths.length || paths.length > 20)
        throw Error("Each capture collection needs 1–20 images.");
      return paths;
    };
    const [lobbyFiles, resultFiles, slotList] = await Promise.all([
      captures(dataset.lobby),
      captures(dataset.result),
      dataset.slotList
        ? fs.readFile(path.resolve(folder, dataset.slotList), "utf8")
        : dataset.slots,
    ]);
    if (config.shadow && !slotList)
      throw Error("Shadow datasets require a slot list.");
    const shadow = config.shadow
      ? await loadShadowDataset(folder, config.shadow, resultFiles.length)
      : null;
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
    const start = performance.now();
    const lobby = await read("lobby", lobbyFiles);
    const result = await read("result", resultFiles);
    const processingMs = Math.round(performance.now() - start);
    const shadowReports = shadow?.matches.map((match) => {
      const proposal = proposeScoreboard(
        match.captures.map((index) => result[index - 1]),
        shadow.registry,
      );
      const observed = proposal.teams.map((team) => ({
        id: team.teamId,
        name: team.teamName,
        placement: team.placement,
        complete: team.issues.length === 0,
        players: team.players.map((value) => ({
          id: value.player.id,
          kills: value.kills,
          uncertain: value.uncertain,
        })),
      }));
      return {
        match: match.number,
        captures: match.captures,
        ...compareShadowMatch(observed, match.official, shadow.rules),
        unmatched: proposal.unmatched,
      };
    });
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
    const fields = (annotations.fields ?? dataset.fields ?? []).map((field) => {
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
      slots: slotList,
      processingMs,
      shadow: shadowReports,
      counts: fields.reduce((counts, field) => {
        const kind = (counts[field.kind] ??= {});
        kind[field.status] = (kind[field.status] ?? 0) + 1;
        return counts;
      }, {}),
      fields,
      manualCorrections:
        annotations.manualCorrections ?? dataset.manualCorrections ?? [],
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
