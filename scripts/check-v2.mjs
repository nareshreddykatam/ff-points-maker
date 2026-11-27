import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { readSheet } from "read-excel-file/node";
import { createSlotWorkbook } from "../src/lib/events/workbook.ts";

const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3002";
const artifacts = process.env.BROWSER_ARTIFACT_DIR;
const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
  downloadsPath: artifacts,
});
const screenshots = async (page, name) => {
  if (!artifacts) return;
  await mkdir(artifacts, { recursive: true });
  await page.screenshot({
    path: join(artifacts, name + ".png"),
    fullPage: true,
    animations: "disabled",
  });
};
const name = "V2 QA " + Date.now();
const findings = [];
try {
  for (const width of [320, 360, 390, 430, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) =>
      errors.push(error.stack || `${error.name}: ${error.message}`),
    );
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /suspend|hydration|use\(\)/i.test(message.text())
      )
        errors.push(message.text());
    });
    await page.goto(origin);
    await page
      .getByRole("heading", { name: "Dashboard", exact: true })
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `dashboard overflow at ${width}`,
    );
    if (width === 390 || width === 1440)
      await screenshots(
        page,
        width === 390 ? "mobile-dashboard" : "desktop-dashboard",
      );
    await page.getByRole("link", { name: "More", exact: true }).click();
    await page.getByRole("link", { name: /Poster templates/ }).click();
    await page
      .getByRole("heading", { name: "Poster templates", exact: true })
      .waitFor();
    await page.reload();
    await page
      .getByRole("heading", { name: "Match Circuit", exact: true })
      .waitFor();
    await page.goto(origin + "/workspace/templates");
    await page
      .getByRole("heading", { name: "Poster templates", exact: true })
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `gallery overflow at ${width}`,
    );
    assert.deepEqual(errors, []);
    if (width === 390) await screenshots(page, "templates-gallery");
    await page.close();
  }
  const page = await browser.newPage({
    viewport: { width: 390, height: 920 },
    acceptDownloads: true,
  });
  page.setDefaultTimeout(30000);
  await page.goto(origin + "/workspace/scrims?create=1");
  await screenshots(page, "mobile-scrim-creation");
  await page.getByLabel("Scrim name").fill(name);
  await page.getByLabel("Date", { exact: true }).fill("2026-11-26");
  await page.getByLabel("Matches", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Scoring preset").selectOption("custom");
  await page.getByLabel("Place 1", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Paste slot list").fill("1. Team 2\n2. Team 10");
  await page.getByRole("button", { name: "Fill team slots" }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Create scrim", exact: true }).click();
  await page.getByRole("heading", { name, exact: true }).waitFor();
  await page
    .getByRole("link", { name: "Enter results for match 1", exact: true })
    .click();
  const matchUrl = page.url();
  await page.getByText("Manual score entry", { exact: true }).click();
  const blob = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 720;
    c.height = 420;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#101827";
    ctx.fillRect(0, 0, 720, 420);
    ctx.fillStyle = "#edf0ff";
    ctx.font = "bold 38px sans-serif";
    ctx.fillText("Synthetic match screenshot", 45, 100);
    return c.toDataURL().split(",")[1];
  });
  await page.route("**/workspace/scrims/**", async (route) => {
    if (route.request().method() === "POST")
      await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page
    .locator('details[open] input[type="file"]')
    .first()
    .setInputFiles({
      name: "results.png",
      mimeType: "image/png",
      buffer: Buffer.from(blob, "base64"),
    });
  await page.waitForFunction(() =>
    document
      .querySelector('img[alt="Uploaded match-end results"]')
      ?.getAttribute("src")
      ?.startsWith("blob:"),
  );
  await page.getByText("Screenshot saved.", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("Manual score entry", { exact: true }).click();
  const image = page
    .getByRole("img", { name: "Uploaded match-end results", exact: true })
    .first();
  await image.waitFor();
  assert.ok(
    await image.evaluate((img) =>
      img.complete
        ? img.naturalWidth > 0
        : new Promise((resolve) => {
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
          }),
    ),
  );
  await page.getByRole("button", { name: "Fullscreen" }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("dialog").getByRole("slider").press("ArrowRight");
  await screenshots(page, "screenshot-preview");
  await page.getByRole("button", { name: "Close preview" }).click();
  const teamSearch = page.getByPlaceholder("Search team name...");
  await teamSearch.fill("TEAM");
  const searchList = page.getByRole("button", { name: /Team (2|10)/ });
  assert.match(await searchList.first().innerText(), /Team 2/);
  await screenshots(page, "mobile-team-search");
  await page.getByRole("button", { name: /^Team 2/ }).click();
  assert.equal(
    await page.getByRole("spinbutton", { name: /Player [1-6] kills/ }).count(),
    6,
  );
  await page.getByLabel("Placement", { exact: true }).selectOption("1");
  await page.getByLabel("Player 1", { exact: true }).fill("Mira");
  await page.getByLabel("Player 1 kills", { exact: true }).fill("7");
  await page.getByLabel("Player 6", { exact: true }).fill("Reserve");
  await page.getByLabel("Player 6 kills", { exact: true }).fill("2");
  await screenshots(page, "six-player-result-entry");
  await page
    .getByRole("button", { name: "Save and enter next team", exact: true })
    .click();
  await page.getByRole("heading", { name: "Team 10", exact: true }).waitFor();
  assert.equal(
    await page.locator('select option[value="1"]').first().isDisabled(),
    true,
  );
  await page.getByLabel("Placement", { exact: true }).selectOption("2");
  await page.getByLabel("Player 1", { exact: true }).fill("Sol");
  await page.getByLabel("Player 1 kills", { exact: true }).fill("3");
  await page
    .getByRole("button", { name: "Save and enter next team", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Review match results", exact: true })
    .waitFor();
  await page
    .getByLabel("Verification reason")
    .fill("Checked all placements and eliminations against the fixture.");
  await page
    .getByRole("button", { name: "Submit match result", exact: true })
    .click();
  await page.getByRole("button", { name: "Standings", exact: true }).click();
  await page
    .getByRole("heading", { name: "Overall standings", exact: true })
    .waitFor();
  await page
    .getByText("19 pts", { exact: true })
    .filter({ visible: true })
    .waitFor();
  await screenshots(page, "overall-standings");
  await page.getByRole("button", { name: "Top Fraggers", exact: true }).click();
  await page.getByRole("heading", { name: "Mira", exact: true }).waitFor();
  await screenshots(page, "player-leaderboard");
  await page.getByRole("button", { name: "Matches", exact: true }).click();
  await page.getByRole("link", { name: "Next match", exact: true }).click();
  await page.getByRole("heading", { name: "Match 2", exact: true }).waitFor();
  if (!(await teamSearch.isVisible()))
    await page.getByText("Manual score entry", { exact: true }).click();
  await teamSearch.fill("Team 2");
  await page.getByRole("button", { name: /^Team 2/ }).click();
  assert.equal(
    await page.getByLabel("Player 1", { exact: true }).inputValue(),
    "Mira",
  );
  assert.equal(
    await page.getByLabel("Player 1 kills", { exact: true }).inputValue(),
    "0",
  );
  await page
    .getByRole("button", { name: "Substitute", exact: true })
    .first()
    .click();
  assert.equal(
    await page.getByLabel("Player 1", { exact: true }).inputValue(),
    "",
  );
  await page.goto(matchUrl);
  await page.getByRole("button", { name: "Posters", exact: true }).click();
  await page
    .getByRole("link", { name: "Overall standings", exact: true })
    .click();
  await page
    .getByRole("img", { name: "Overall standings poster preview", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Download PNG", exact: true })
    .waitFor();
  await screenshots(page, "poster-editor");
  const response = page.waitForResponse(
    (response) => response.url().endsWith("/download"),
    { timeout: 12000 },
  );
  const download = page
    .waitForEvent("download", { timeout: 12000 })
    .catch(() => null);
  await page.getByRole("button", { name: "Download PNG", exact: true }).click();
  const receipt = await response;
  assert.equal(receipt.status(), 200);
  assert.equal(receipt.headers()["content-type"], "image/png");
  if (!/attachment/.test(receipt.headers()["content-disposition"] ?? ""))
    throw Error("Download did not return an attachment");
  const file = await download;
  const failure = await file?.failure();
  if (file && !failure) {
    if (artifacts) await file.saveAs(join(artifacts, file.suggestedFilename()));
    findings.push("Chromium saved PNG to disk.");
  } else
    findings.push(
      "Chromium received the authenticated PNG attachment; native disk save remained unavailable.",
    );
  await page.goto(origin + "/workspace/tournaments?create=1");
  await page.getByLabel("Tournament name").fill(name + " Cup");
  await page.getByLabel("Start date").fill("2026-11-26");
  const proceed = page.getByRole("button", { name: "Continue", exact: true });
  await proceed.click();
  await page.getByLabel("Registered slots").fill("2");
  await proceed.click();
  await page.getByRole("button", { name: "Add round", exact: true }).click();
  await page.getByLabel("Round 1 name").fill("Qualifiers");
  await page.getByRole("button", { name: "Add round", exact: true }).click();
  await page.getByLabel("Round 2 name").fill("Grand Final");
  await proceed.click();
  await proceed.click();
  await page.getByLabel("Qualifiers qualifiers per group").fill("1");
  await proceed.click();
  await proceed.click();
  await proceed.click();
  await page
    .getByRole("button", { name: "Create tournament", exact: true })
    .click();
  await page
    .getByRole("heading", { name: name + " Cup", exact: true })
    .waitFor();
  await page
    .getByLabel("Source group")
    .selectOption({ label: "Qualifiers · Group 1" });
  await page
    .getByLabel("Next-round destination")
    .selectOption({ label: "Grand Final · Group 1" });
  await page.getByLabel("Seats (0 removes route)").fill("1");
  await page.getByRole("button", { name: "Save route" }).click();
  await page
    .getByText("→ Grand Final · Group 1 · 1 teams", { exact: true })
    .waitFor();
  await screenshots(page, "tournament-roadmap");
  await page.getByRole("button", { name: "Teams", exact: true }).click();
  await page.getByText("Import XLSX", { exact: true }).click();
  await page.getByLabel("Excel workbook").setInputFiles({
    name: "teams.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(createSlotWorkbook([["Team"], ["Alpha"], ["Zulu"]])),
  });
  await page.getByRole("button", { name: "Import teams" }).click();
  await page
    .getByText("2 registered · 2 unassigned", { exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Randomise first-round groups" })
    .click();
  await page.reload();
  await page
    .getByText("2 registered · 0 unassigned", { exact: true })
    .waitFor();
  const excel = await page.request.get(
    page.url().split("?")[0] + "/slots.xlsx",
  );
  assert.equal(excel.status(), 200);
  assert.deepEqual(
    (await readSheet(await excel.body(), 1))
      .slice(1)
      .map((row) => row[3])
      .sort(),
    ["Alpha", "Zulu"],
  );
  if (
    !(await page.getByRole("button", { name: "Publish roadmap" }).isVisible())
  )
    await page
      .getByRole("button", { name: "Rounds and groups", exact: true })
      .click();
  await page.getByRole("button", { name: "Publish roadmap" }).click();
  await page.getByRole("link", { name: "Open group results" }).first().click();
  await page.getByText("Manual score entry", { exact: true }).click();
  await teamSearch.fill("Alpha");
  await page.getByRole("button", { name: /^Alpha/ }).click();
  await page.getByLabel("Placement", { exact: true }).selectOption("1");
  await page.getByLabel("Player 1", { exact: true }).fill("Ace");
  await page.getByLabel("Player 1 kills", { exact: true }).fill("4");
  await page
    .getByRole("button", { name: "Save and enter next team", exact: true })
    .click();
  await page.getByRole("heading", { name: "Zulu", exact: true }).waitFor();
  await page.getByLabel("Placement", { exact: true }).selectOption("2");
  await page.getByLabel("Player 1", { exact: true }).fill("Dash");
  await page.getByLabel("Player 1 kills", { exact: true }).fill("2");
  await page
    .getByRole("button", { name: "Save and enter next team", exact: true })
    .click();
  await page
    .getByLabel("Verification reason")
    .fill("Checked all placements and eliminations against the fixture.");
  await page
    .getByRole("button", { name: "Submit match result", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve submission", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Finalise qualification", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Finalised qualification", exact: true })
    .waitFor();
  await page.getByText("Qualified", { exact: true }).waitFor();
  await page.goto(origin + "/admin");
  if (process.env.SHARED_WORKSPACE === "1") {
    assert.equal(new URL(page.url()).pathname, "/login");
  } else {
    await page
      .getByRole("button", { name: "Open admin demo", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Platform administration", exact: true })
      .waitFor();
    await screenshots(page, "platform-admin");
  }
  await page.goto(origin);
  assert.equal(
    await page
      .getByRole("link", { name: "Platform admin", exact: true })
      .count(),
    0,
  );
  console.log(
    "PASS six breakpoints, template navigation and reload, mobile scrim wizard and six-player scoring, private screenshot reload and zoom, saved player defaults, PNG attachment and separate admin.",
  );
  for (const finding of findings) console.log(finding);
} finally {
  await browser.close();
}
