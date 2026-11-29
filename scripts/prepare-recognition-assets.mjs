import { copyFile, mkdir } from "node:fs/promises";
const base = new URL("../", import.meta.url);
const target = new URL("public/recognition-runtime/v1/", base);
await mkdir(target, { recursive: true });
for (const file of [
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.mjs",
])
  await copyFile(
    new URL("node_modules/onnxruntime-web/dist/" + file, base),
    new URL(file, target),
  );
