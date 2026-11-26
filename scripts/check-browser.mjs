import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, devices } from "playwright-core";

const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
});

try {
  for (const [name, profile] of [
    ["desktop", devices["Desktop Chrome"]],
    ["mobile", devices["Pixel 7"]],
  ]) {
    const context = await browser.newContext(profile);
    const page = await context.newPage();
    for (const route of [
      "/workspace",
      "/workspace/settings",
      "/workspace/admin",
      "/workspace/scrims",
    ]) {
      await page.goto(origin + route);
      assert.equal(new URL(page.url()).pathname, "/login");
      assert.equal(new URL(page.url()).searchParams.get("notice"), "sign-in");
    }
    await page.getByRole("button", { name: "Continue with Google" }).waitFor();
    assert.equal(await page.title(), "FF Points Maker");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      "Continue with Google",
    );
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await mkdir(process.env.BROWSER_ARTIFACT_DIR, { recursive: true });
      await page.screenshot({
        path: join(process.env.BROWSER_ARTIFACT_DIR, `ff-login-${name}.png`),
        fullPage: true,
      });
    }
    await page.goto(origin + "/auth/callback?code=invalid-test-code");
    assert.equal(new URL(page.url()).pathname, "/login");
    assert.equal(new URL(page.url()).searchParams.get("notice"), "callback");
    console.log(
      `PASS ${name}: responsive login, keyboard focus, protected routes and invalid callback.`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
