import { recognitionEnabled } from "@/lib/events/recognition-feature";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  if (!recognitionEnabled) return new Response(null, { status: 404 });
  const { file } = await params;
  let asset: string;
  if (file === "worker.min.js") asset = "tesseract.js/dist/worker.min.js";
  else if (file === "eng.traineddata.gz")
    asset = "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz";
  else if (
    /^tesseract-core(?:-(?:simd|relaxedsimd))?-lstm\.wasm(?:\.js)?$/.test(file)
  )
    asset = `tesseract.js-core/${file}`;
  else return new Response(null, { status: 404 });
  try {
    const data = await readFile(join(process.cwd(), "node_modules", asset));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": file.endsWith(".js")
          ? "application/javascript"
          : file.endsWith(".wasm")
            ? "application/wasm"
            : "application/octet-stream",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
