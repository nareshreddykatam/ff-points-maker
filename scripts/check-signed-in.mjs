import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createServerClient } from "@supabase/ssr";
import { chromium, devices } from "playwright-core";

const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3000";
const email = process.env.FF_TEST_EMAIL;
const password = process.env.FF_TEST_PASSWORD;
assert.ok(email && password, "Use an isolated Supabase test account.");
const cookies = new Map();
const user = createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  {
    cookies: {
      getAll: () => [...cookies.values()],
      setAll: (updates) => {
        for (const cookie of updates) cookies.set(cookie.name, cookie);
      },
    },
  },
);
const session = await user.auth.signInWithPassword({ email, password });
assert.ok(
  session.data.session,
  `Test account sign-in failed (${session.error?.code}).`,
);

const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
  downloadsPath: process.env.BROWSER_ARTIFACT_DIR,
});
try {
  const context = await browser.newContext({ acceptDownloads: true });
  await context.addCookies(
    [...cookies.values()].map(({ name, value }) => ({
      name,
      value,
      url: origin,
    })),
  );
  const page = await context.newPage();
  await page.goto(origin + "/workspace");
  await page.getByRole("heading", { name: "Dashboard" }).waitFor();
  await page.getByText("Completed matches", { exact: true }).waitFor();

  await page.goto(origin + "/workspace/settings");
  await page.getByLabel("Display name").fill("Browser QA");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByRole("status").getByText("Profile saved.").waitFor();

  await page.goto(origin + "/workspace/scrims");
  await page.getByLabel("Scrim name").fill("Browser QA fixture");
  await page.getByLabel("Date", { exact: true }).fill("2026-11-26");
  await page.getByLabel("Teams, one name per line").fill("Alpha\nZulu");
  await page.getByRole("button", { name: "Create scrim" }).click();
  await page.getByRole("heading", { name: "Browser QA fixture" }).waitFor();

  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#313f31";
    ctx.fillRect(0, 0, 120, 60);
    return canvas.toDataURL().split(",")[1];
  });
  await page.getByLabel("Upload or replace screenshot").setInputFiles({
    name: "synthetic-match.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await page.getByLabel("Alpha placement").selectOption("1");
  await page.getByLabel("Zulu placement").selectOption("2");
  await page.getByLabel("Alpha kills").fill("5");
  await page.getByLabel("Zulu kills").fill("3");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByRole("status").getByText("Draft saved.").waitFor();
  await page.getByRole("img", { name: "Uploaded match-end results" }).waitFor();
  await page.getByRole("button", { name: "Submit result" }).click();
  await page.getByRole("status").getByText("Result submitted.").waitFor();
  const standings = page
    .getByRole("heading", { name: "Overall standings" })
    .locator("..");
  assert.match(await standings.getByRole("row").nth(1).innerText(), /Alpha/);
  assert.match(await standings.getByRole("row").nth(2).innerText(), /Zulu/);

  const mobile = await browser.newContext(devices["Pixel 7"]);
  await mobile.addCookies(await context.cookies());
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(page.url());
  await mobilePage.getByRole("heading", { name: "Result entry" }).waitFor();
  assert.ok(
    await mobilePage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await mobile.close();

  await page.getByRole("link", { name: "Overall poster" }).click();
  await page
    .getByRole("img", { name: "Overall standings poster preview" })
    .waitFor();
  const downloadButton = page.getByRole("button", { name: "Download PNG" });
  await page.waitForFunction(() =>
    [...document.querySelectorAll("button")].some(
      (button) => button.textContent === "Download PNG" && !button.disabled,
    ),
  );
  const downloadEvent = page.waitForEvent("download");
  await downloadButton.click();
  const download = await downloadEvent;
  assert.equal(download.suggestedFilename(), "ff-points-overall-1.png");
  const failure = await download.failure();
  if (failure && process.env.ALLOW_HEADLESS_DOWNLOAD_CANCEL !== "1")
    assert.fail("PNG download failed: " + failure);
  const pngData = await page
    .getByRole("img", { name: "Overall standings poster preview" })
    .evaluate((canvas) => canvas.toDataURL("image/png").split(",")[1]);
  const rendered = Buffer.from(pngData, "base64");
  assert.equal(rendered.readUInt32BE(0), 0x89504e47);
  assert.equal(rendered.readUInt32BE(16), 1920);
  assert.equal(rendered.readUInt32BE(20), 1080);
  if (process.env.BROWSER_ARTIFACT_DIR) {
    await mkdir(process.env.BROWSER_ARTIFACT_DIR, { recursive: true });
    const artifact = join(
      process.env.BROWSER_ARTIFACT_DIR,
      "ff-standings-preview.png",
    );
    if (failure) await writeFile(artifact, rendered);
    else await download.saveAs(artifact);
  }
  if (failure)
    console.log(
      "PENDING browser-managed file save: Chrome canceled the download. Verified the 1920×1080 PNG bytes directly.",
    );
  else console.log("PASS browser-managed PNG download.");

  await page.goto(origin + "/workspace/admin");
  await page
    .getByText("This page could not be found.", { exact: true })
    .waitFor();
  await page.goto(origin + "/workspace/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  console.log(
    "PASS signed-in browser: dashboard, profile, scrim, screenshot, draft, submission, standings, PNG, admin denial and logout.",
  );
} finally {
  await browser.close();
}
