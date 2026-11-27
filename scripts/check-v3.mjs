import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3002";
const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
});
const name = "OCR QA " + Date.now();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  page.setDefaultTimeout(28000);
  await page.goto(origin + "/workspace/rosters");
  await page.getByLabel("Team name", { exact: true }).fill(name);
  await page.getByLabel("Team tag", { exact: true }).fill("V3");
  await page.getByLabel("IGN", { exact: true }).fill("MIRA");
  await page.getByRole("button", { name: "Add player", exact: true }).click();
  await page.getByLabel("IGN", { exact: true }).last().fill("SOL");
  await page.getByRole("button", { name: "Save roster", exact: true }).click();
  await page.getByText("Saved 1 roster(s).", { exact: true }).waitFor();
  await page.goto(origin + "/workspace/scrims?create=1");
  await page.getByLabel("Scrim name").fill(name);
  await page.getByLabel("Date", { exact: true }).fill("2026-11-26");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await page.getByLabel("Team count", { exact: true }).fill("1");
  await next.click();
  await next.click();
  await page.getByText(/Enter or edit teams/).click();
  await page.getByLabel("Team 1", { exact: true }).fill(name);
  await next.click();
  await next.click();
  await page.getByRole("button", { name: "Create scrim", exact: true }).click();
  await page
    .getByRole("link", { name: "Enter results for match 1", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Add results from screenshots", exact: true })
    .waitFor();
  await page
    .getByText("Pair screenshots or manage linked rosters", { exact: true })
    .click();
  await page
    .getByText("Link registered teams before recognition", { exact: true })
    .click();
  await page
    .getByLabel("Event team", { exact: true })
    .selectOption({ label: name });
  await page
    .getByLabel("Registered roster", { exact: true })
    .selectOption({ label: name });
  await page.getByRole("button", { name: "Link roster", exact: true }).click();
  await page.getByText("Roster linked.", { exact: true }).waitFor();
  await page.reload();
  await page.waitForLoadState("networkidle");
  const base64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1100;
    c.height = 620;
    const g = c.getContext("2d");
    g.fillStyle = "#141722";
    g.fillRect(0, 0, 1100, 620);
    g.fillStyle = "#ffffff";
    g.font = "bold 54px Arial";
    g.fillText("Placement 2", 90, 100);
    g.fillText("Player", 100, 220);
    g.fillText("MIRA", 100, 340);
    g.fillText("SOL", 100, 460);
    g.textAlign = "center";
    g.fillText("Kills", 730, 220);
    g.fillText("7", 730, 340);
    g.fillText("2", 730, 460);
    return c.toDataURL("image/png").split(",")[1];
  });
  const buffer = Buffer.from(base64, "base64");
  await page.getByLabel("Upload screenshots", { exact: true }).setInputFiles([
    { name: "synthetic-scoreboard.png", mimeType: "image/png", buffer },
    { name: "identical-copy.png", mimeType: "image/png", buffer },
  ]);
  await page
    .getByText(/This screenshot is already in the review queue/)
    .waitFor({ timeout: 85000 });
  const panel = page
    .locator("article")
    .filter({ hasText: "recognition confidence" });
  await panel.waitFor();
  assert.equal(await panel.getByLabel("Placement").inputValue(), "2");
  assert.deepEqual(
    await panel
      .getByRole("spinbutton")
      .evaluateAll((inputs) => inputs.map((input) => input.value)),
    ["7", "2"],
  );
  await panel.getByRole("spinbutton").last().fill("");
  await panel.getByRole("button", { name: "Save review draft" }).click();
  await page
    .getByText("Review draft saved. Incomplete fields remain unpublished.")
    .waitFor();
  await page.reload();
  await panel.waitFor();
  assert.equal(await panel.getByRole("spinbutton").last().inputValue(), "");
  assert.equal(
    await page
      .getByRole("button", { name: "Publish match", exact: true })
      .isDisabled(),
    true,
  );
  await page
    .getByText("Review saved screenshot drafts", { exact: true })
    .click();
  const overview = page
    .getByText("Review fields across matches", { exact: true })
    .locator("..");
  await overview.locator("summary").first().click();
  await overview.getByText("Match 1 · 1 team drafts", { exact: true }).click();
  const inlineKills = overview.getByRole("spinbutton", {
    name: "Eliminations",
  });
  assert.equal(await inlineKills.last().inputValue(), "");
  await inlineKills.last().fill("2");
  await overview
    .getByRole("button", { name: "Save all edited review drafts" })
    .click();
  await overview
    .getByText("Review drafts saved. Official results are unchanged.", {
      exact: true,
    })
    .waitFor();
  await page.reload();
  await panel.waitFor();
  assert.equal(await panel.getByRole("spinbutton").last().inputValue(), "2");
  await panel
    .getByLabel("I checked this team and its result against the screenshot")
    .check();
  assert.equal(
    await page
      .getByRole("button", { name: "Publish match", exact: true })
      .isDisabled(),
    true,
  );
  await panel
    .getByLabel("Verification note")
    .fill("Compared placement and kills with the original.");
  await page
    .getByRole("button", { name: "Publish match", exact: true })
    .click();
  await page.getByRole("button", { name: "Standings", exact: true }).click();
  await page
    .getByText("9 pts", { exact: true })
    .filter({ visible: true })
    .waitFor();
  await page.getByRole("button", { name: "Top Fraggers", exact: true }).click();
  await page.getByRole("heading", { name: "MIRA", exact: true }).waitFor();
  const leader = page.locator("article").filter({ hasText: "Top fragger · 1" });
  await leader.getByRole("heading", { name: "MIRA", exact: true }).waitFor();
  await leader.getByText(/7 kills/).waitFor();
  await page
    .getByRole("button", { name: "Match standings", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Match 1 standings", exact: true })
    .waitFor();
  await page
    .getByText("9 pts", { exact: true })
    .filter({ visible: true })
    .waitFor();
  await page.getByRole("button", { name: "Matches", exact: true }).click();
  await page.getByText("Revision history", { exact: true }).click();
  await page.getByText(/Revision 1 · Submitted/).waitFor();
  await page.getByRole("button", { name: "Posters", exact: true }).click();
  const posters = await Promise.all(
    ["Match 1 results", "Top Fraggers"].map((name) =>
      page.getByRole("link", { name, exact: true }).getAttribute("href"),
    ),
  );
  for (const href of posters) {
    assert.ok(href);
    await page.goto(new URL(href, origin).href);
    await page.getByRole("img", { name: /poster preview/i }).waitFor();
    const download = page.waitForResponse(
      (response) => response.url().endsWith("/download"),
      { timeout: 12000 },
    );
    await page
      .getByRole("button", { name: "Download PNG", exact: true })
      .click();
    const receipt = await download;
    assert.equal(receipt.status(), 200);
    assert.equal(receipt.headers()["content-type"], "image/png");
    assert.match(receipt.headers()["content-disposition"] ?? "", /attachment/);
  }
  console.log(
    "PASS mobile roster registration, private bulk upload, real Tesseract extraction (2 names, 2 kill values, placement), duplicate rejection, reviewed publication and player standings on a synthetic screenshot.",
  );
} finally {
  await browser.close();
}
