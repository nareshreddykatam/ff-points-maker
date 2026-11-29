import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3002";
const privateFiles = process.env.V7_PRIVATE_SCREENSHOTS?.split("|") ?? [];
if (privateFiles.length !== 2)
  throw Error("Supply two private screenshots via V7_PRIVATE_SCREENSHOTS.");
const browser = await chromium.launch({
  channel: "chrome",
  executablePath: process.env.BROWSER_EXECUTABLE,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  page.setDefaultTimeout(35000);
  if (
    process.env.VERCEL_OIDC_TOKEN &&
    new URL(origin).hostname.endsWith(".vercel.app")
  ) {
    await page.route(
      (url) => url.origin === new URL(origin).origin,
      async (route) => {
        await route.continue({
          headers: {
            ...route.request().headers(),
            "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN,
          },
        });
      },
    );
  }
  let matchUrl = process.env.V7_MATCH_URL;
  if (!matchUrl) {
    await page.goto(origin + "/workspace/scrims?create=1");
    await page.getByLabel("Scrim name").fill("V7 QA " + Date.now());
    await page.getByLabel("Date", { exact: true }).fill("2026-11-28");
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await page.getByLabel("Team count", { exact: true }).fill("1");
    await next.click();
    await next.click();
    await page.getByText(/Enter or edit teams/).click();
    await page.getByLabel("Team 1", { exact: true }).fill("QA team");
    await next.click();
    await next.click();
    await page
      .getByRole("button", { name: "Create scrim", exact: true })
      .click();
    await page
      .getByRole("link", { name: "Enter results for match 1", exact: true })
      .click();
    matchUrl = page.url();
  } else await page.goto(matchUrl, { waitUntil: "domcontentloaded" });
  const heading = page.getByText("AI Recognition Beta", { exact: true });
  await heading.click();
  const models = new Set();
  const networkPosts = [];
  page.on("response", (response) => {
    if (
      response.ok() &&
      /\.(onnx|wasm)$/.test(new URL(response.url()).pathname)
    )
      models.add(new URL(response.url()).pathname);
  });
  page.on("request", (request) => {
    if (request.method() === "POST") networkPosts.push(request.url());
  });
  const fake = await readFile(privateFiles[0]);
  const inputs = [
    ...privateFiles,
    { name: "duplicate.jpg", mimeType: "image/jpeg", buffer: fake },
  ];
  const chooser = page.getByLabel("Select or drop original screenshots");
  const real = await Promise.all(
    inputs.map(async (f, i) =>
      typeof f === "string"
        ? {
            name: "private-" + i + ".jpg",
            mimeType: "image/jpeg",
            buffer: await readFile(f),
          }
        : f,
    ),
  );
  await chooser.setInputFiles(real);
  const start = performance.now();
  await page
    .getByRole("button", { name: "Run recognition", exact: true })
    .click();
  await page
    .getByText(/Browser OCR and ONNX \(2 of 2 images\)/)
    .waitFor({ timeout: 220000 });
  const elapsedMs = Math.round(performance.now() - start);
  const summary = await page
    .getByText(/Browser OCR and ONNX \(2 of 2 images\)/)
    .innerText();
  assert.match(summary, /1 duplicate\(s\) skipped/);
  const inference = await page.getByText(/neural row regions/).innerText();
  assert.match(inference, /[1-9]\d* neural row regions/);
  assert.match(inference, /[1-9]\d* CNN checks agreed/);
  assert.equal([...models].filter((x) => x.endsWith(".onnx")).length, 3);
  assert.ok(
    [...models].some(
      (x) => x.startsWith("/recognition-runtime") && x.endsWith(".wasm"),
    ),
  );
  assert.deepEqual(networkPosts, []);
  await page.getByRole("button", { name: "Save local draft" }).click();
  await page
    .getByText("Draft saved on this browser.", { exact: true })
    .waitFor();
  await page.reload();
  await page.getByText("AI Recognition Beta", { exact: true }).click();
  await page.getByRole("button", { name: "Resume local draft" }).click();
  await page.getByText(/Local draft loaded/).waitFor();
  for (const width of [320, 360, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Width " + width + " overflowed",
    );
  }
  const out = process.env.BROWSER_ARTIFACT_DIR;
  if (out) {
    await mkdir(out, { recursive: true });
    for (const [name, width] of [
      ["mobile", 390],
      ["desktop", 1440],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({
        path: join(out, "v7-beta-" + name + ".png"),
        fullPage: true,
      });
    }
  }
  console.log(
    JSON.stringify({
      elapsedMs,
      summary,
      inference,
      models: [...models],
      privacyPosts: networkPosts.length,
      matchUrl,
    }),
  );
} finally {
  await browser.close();
}
