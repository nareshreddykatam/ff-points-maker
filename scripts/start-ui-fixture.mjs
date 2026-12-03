import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (process.env.NODE_ENV === "production")
  throw new Error("The local UI fixture cannot run in production.");

const tempDirectory = mkdtempSync(join(tmpdir(), "ffpm-ui-fixture-"));
const storePath = join(tempDirectory, "fixture.json");
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3011",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "development",
      FF_LOCAL_UI_FIXTURE: "1",
      FF_APPROVED_UI_ENABLED: process.env.FF_APPROVED_UI_ENABLED ?? "1",
      FF_LOCAL_UI_FIXTURE_STORE: storePath,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);

function cleanup() {
  try {
    rmSync(tempDirectory, { recursive: true, force: true });
  } catch {
    // The OS temp fixture is disposable; server shutdown remains successful.
  }
}
process.once("exit", cleanup);
process.once("SIGINT", () => server.kill("SIGINT"));
process.once("SIGTERM", () => server.kill("SIGTERM"));
server.on("exit", (code) => {
  cleanup();
  process.exitCode = code ?? 1;
});
