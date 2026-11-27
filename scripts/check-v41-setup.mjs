import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3002";
const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
});
const title = "V4.1 setup QA " + Date.now();
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 840 } });
  await page.goto(origin + "/workspace");
  await page.getByRole("link", { name: "Create scrim", exact: true }).click();
  await page.getByLabel("Scrim name").fill(title);
  await page.getByLabel("Date", { exact: true }).fill("2026-11-26");
  await page.getByLabel("Matches", { exact: true }).fill("6");
  await page.getByLabel("Team count", { exact: true }).fill("12");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await next.click();
  await page.reload();
  await page
    .getByRole("heading", { name: "Scoring rules", exact: true })
    .waitFor();
  assert.equal(
    await page.getByLabel("Place 1", { exact: true }).isVisible(),
    false,
  );
  await next.click();
  await page
    .getByLabel("Paste slot list")
    .fill(
      Array.from(
        { length: 12 },
        (_, i) => `${i + 1}. Fixture Team ${i + 1}`,
      ).join("\n"),
    );
  await page.getByRole("button", { name: "Fill team slots" }).click();
  await page.getByText(/12 of 12 teams added/).waitFor();
  await next.click();
  await page.getByText("1. Fixture Team 1", { exact: true }).click();
  await page
    .getByLabel("Player 1", { exact: true })
    .filter({ visible: true })
    .fill("Fixture Captain");
  await page.getByRole("checkbox", { name: "I verified this roster" }).check();
  await next.click();
  await page.getByRole("button", { name: "Create scrim", exact: true }).click();
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  assert.equal(
    await page
      .locator("ul")
      .filter({ has: page.getByRole("link", { name: /Match 6/ }) })
      .getByRole("listitem")
      .count(),
    6,
  );
  await page.getByRole("button", { name: "Teams", exact: true }).click();
  await page
    .getByText("Roster linked", { exact: true })
    .filter({ visible: true })
    .waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Teams", exact: true }).click();
  await page
    .getByText("Roster linked", { exact: true })
    .filter({ visible: true })
    .waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "PASS 320 px scrim setup, reload recovery, pasted 12 teams, six matches and confirmed roster persistence.",
  );
} finally {
  await browser.close();
}
