import assert from "node:assert/strict";
import { chromium, devices } from "playwright-core";
import { readSheet } from "read-excel-file/node";
import { createSlotWorkbook } from "../src/lib/events/workbook.ts";

const origin = "http://127.0.0.1:3002";
const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
});
const runName = `Demo QA ${Date.now()}`;

try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.getByRole("heading", { name: "Dashboard", exact: true }).waitFor();
  const switchTo = async (role) => {
    await page.getByLabel("Local demo role").selectOption(role);
    await page.getByRole("button", { name: "Switch role" }).click();
    await page
      .getByRole("heading", { name: "Dashboard", exact: true })
      .waitFor();
    assert.equal(await page.getByLabel("Local demo role").inputValue(), role);
  };
  await page.goto(origin + "/workspace/organisations");
  await page.getByRole("link", { name: /FF Points Maker · Demo/ }).click();
  await page.getByRole("heading", { name: "Staff permissions" }).waitFor();
  await page.getByText("Demo Staff", { exact: true }).waitFor();
  await page.goto(origin + "/workspace/tournaments");
  await page.getByLabel("Tournament name").fill(runName);
  await page.getByLabel("Registered slots").fill("2");
  await page.getByLabel("Start date").fill("2026-11-26");
  await page.getByRole("button", { name: "Create tournament" }).click();
  await page.getByRole("heading", { name: runName, exact: true }).waitFor();
  const eventUrl = page.url();
  const round = page
    .getByRole("heading", { name: "Add round", exact: true })
    .locator("..");
  await round.getByLabel("Round name").fill("Qualifiers");
  await round.getByLabel("Capacity per group").fill("2");
  await round.getByLabel("Qualifiers per group").fill("1");
  await round.getByRole("button", { name: "Add round" }).click();
  await page
    .getByRole("heading", { name: "Qualifiers", exact: true })
    .waitFor();
  await round.getByLabel("Round name").fill("Grand Final");
  await round.getByLabel("Capacity per group").fill("1");
  await round.getByLabel("Qualifiers per group").fill("0");
  await round.getByRole("button", { name: "Add round" }).click();
  await page
    .getByRole("heading", { name: "Grand Final", exact: true })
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
  await page
    .getByText("2 registered · 0 unassigned", { exact: true })
    .waitFor();
  const response = await page.request.get(
    eventUrl.split("?")[0] + "/slots.xlsx",
  );
  assert.equal(response.status(), 200);
  const rows = await readSheet(await response.body(), 1);
  assert.deepEqual(
    rows
      .slice(1)
      .map((row) => row[3])
      .sort(),
    ["Alpha", "Zulu"],
  );
  await page.getByRole("button", { name: "Publish roadmap" }).click();
  await page.getByRole("link", { name: "Open group results" }).first().click();
  await page.getByLabel("Alpha placement").selectOption("1");
  await page.getByLabel("Zulu placement").selectOption("2");
  await page.getByLabel("Alpha kills").fill("4");
  await page.getByLabel("Zulu kills").fill("2");
  await page.getByRole("button", { name: "Submit result" }).click();
  await page.getByRole("button", { name: "Approve submission" }).click();
  await page.getByRole("button", { name: "Finalise qualification" }).click();
  await page
    .getByRole("heading", { name: "Finalised qualification" })
    .waitFor();
  await page.getByText("Qualified", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Qualification poster" }).click();
  const canvas = page.getByRole("img", {
    name: "Qualification poster preview",
  });
  await canvas.waitFor();
  await page.waitForFunction(() =>
    [...document.querySelectorAll("button")].some(
      (x) => x.textContent === "Download PNG" && !x.disabled,
    ),
  );
  assert.equal(await canvas.evaluate((el) => el.width), 1920);
  await page.evaluate(() => {
    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      if (blob.type === "image/png") window.demoDownloadBlob = blob;
      return createObjectURL(blob);
    };
  });
  await page.getByRole("button", { name: "Download PNG" }).click();
  await page.waitForFunction(() => Boolean(window.demoDownloadBlob));
  const packed = Buffer.from(
    await page.evaluate(async () =>
      Array.from(new Uint8Array(await window.demoDownloadBlob.arrayBuffer())),
    ),
  );
  assert.equal(packed.readUInt32BE(0), 0x89504e47);
  assert.equal(packed.readUInt32BE(20), 1080);
  await page.goto(origin + "/workspace/history");
  await page.getByRole("link", { name: new RegExp(runName) }).waitFor();
  await switchTo("staff");
  await page.goto(origin + "/workspace/organisations");
  await page.getByRole("link", { name: /FF Points Maker · Demo/ }).click();
  assert.equal(
    await page.getByRole("heading", { name: "Staff permissions" }).count(),
    0,
  );
  await page.goto(origin + "/workspace/admin");
  await page
    .getByRole("heading", { name: "Platform access restricted", exact: true })
    .waitFor();
  await switchTo("admin");
  await page.goto(origin + "/workspace/admin");
  await page
    .getByRole("heading", { name: "Platform administration" })
    .waitFor();
  const form = page
    .getByRole("heading", { name: "Create poster template" })
    .locator("..");
  await form.getByLabel("Name", { exact: true }).fill(runName + " template");
  await form.getByRole("button", { name: "Create template" }).click();
  await page.getByText(new RegExp(runName + " template")).waitFor();
  await switchTo("owner");
  await page.goto(origin + "/workspace/settings");
  await page.getByRole("heading", { name: "Settings" }).waitFor();
  await page.getByLabel("Display name").fill("Demo Owner");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Profile saved." })
    .waitFor();
  await page.goto(origin + "/workspace/scrims");
  await page.getByLabel("Scrim name").fill(runName + " Scrim");
  await page.getByLabel("Date", { exact: true }).fill("2026-11-26");
  await page.getByLabel("Teams, one name per line").fill("Alpha\nZulu");
  await page.getByRole("button", { name: "Create scrim" }).click();
  await page.getByRole("heading", { name: runName + " Scrim" }).waitFor();
  await page.getByLabel("Upload or replace screenshot").setInputFiles({
    name: "demo-score.png",
    mimeType: "image/png",
    buffer: packed,
  });
  await page.getByLabel("Alpha placement").selectOption("1");
  await page.getByLabel("Zulu placement").selectOption("2");
  await page.getByLabel("Alpha kills").fill("6");
  await page.getByLabel("Zulu kills").fill("2");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByRole("status").filter({ hasText: "Draft saved." }).waitFor();
  await page.getByRole("img", { name: "Uploaded match-end results" }).waitFor();
  await page.getByRole("button", { name: "Submit result" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Result submitted." })
    .waitFor();
  const standings = page
    .getByRole("heading", { name: "Overall standings" })
    .locator("..");
  assert.match(await standings.getByRole("row").nth(1).innerText(), /Alpha/);
  const tablet = await browser.newPage({
    ...devices["Desktop Chrome"],
    viewport: { width: 820, height: 1100 },
  });
  const mobile = await browser.newPage(devices["Pixel 7"]);
  for (const view of [tablet, mobile]) {
    await view.goto(origin);
    await view
      .getByRole("heading", { name: "Dashboard", exact: true })
      .waitFor();
    assert.ok(
      await view.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  console.log(
    "PASS local desktop, tablet and mobile dashboard; owner, staff and scoped admin; XLSX import/export; tournament scoring, qualification, poster PNG bytes, history and settings.",
  );
} finally {
  await browser.close();
}
