import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import { chromium } from "playwright-core";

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

  await page.goto(origin + "/admin");
  await page
    .getByText("This page could not be found.", { exact: true })
    .waitFor();
  await page.goto(origin + "/workspace/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  console.log(
    "PASS signed-in browser: dashboard, profile, admin denial and logout.",
  );
} finally {
  await browser.close();
}
