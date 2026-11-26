import { spawn } from "node:child_process";

process.loadEnvFile(".env.demo.local");
if (process.env.FF_LOCAL_DEMO !== "1")
  throw new Error("Local demo mode must be explicitly enabled.");
const dev = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3002",
  ],
  { stdio: "inherit", env: { ...process.env, NODE_ENV: "development" } },
);
dev.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
