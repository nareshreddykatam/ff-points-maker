import type { Evidence, ScreenRead } from "./layout-evidence";
import { findTwoDigitSplit } from "./digit-segmentation";

export const modelVersion = "v63-browser-v1";
const asset = "/recognition-models/v1/";
type ModelRun = {
  screen: ScreenRead;
  detectorRows: number;
  numericReadings: number;
};
export type PreviewBox = [number, number, number, number];

async function sessions() {
  const ort = await import("onnxruntime-web/wasm");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = location.origin + "/recognition-runtime/v1/";
  const loaded = await Promise.all(
    ["scoreboard-centers", "kill-digit-cnn", "kill-digit-cnn-round2"].map(
      (name) =>
        ort.InferenceSession.create(asset + name + ".onnx", {
          executionProviders: ["wasm"],
        }),
    ),
  );
  return { ort, detector: loaded[0], digits: loaded.slice(1) };
}
let cached: ReturnType<typeof sessions> | undefined;
function load() {
  return (cached ??= sessions().catch((error: unknown) => {
    cached = undefined;
    throw error;
  }));
}

function glyphs(ctx: CanvasRenderingContext2D, box: PreviewBox) {
  const { width, height } = ctx.canvas;
  const [nx, ny, nw, nh] = box;
  const x = Math.max(0, Math.floor(nx * width));
  const y = Math.max(0, Math.floor(ny * height));
  const w = Math.min(width - x, Math.ceil(nw * width));
  const h = Math.min(height - y, Math.ceil(nh * height));
  if (w < 4 || h < 6 || w * h > 600_000) return [];
  const { data } = ctx.getImageData(x, y, w, h);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b);
    const delta = max - min;
    if (max < 115 || delta / max < 105 / 255 || r !== max) continue;
    const hue = (30 * (g - b)) / delta;
    if (hue >= 13 && hue <= 39) mask[i] = 1;
  }
  const regions: {
    left: number;
    top: number;
    width: number;
    height: number;
    pixels: number[];
  }[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    mask[i] = 0;
    const pixels = [i];
    let left = w,
      top = h,
      right = 0,
      bottom = 0;
    for (let j = 0; j < pixels.length; j++) {
      const id = pixels[j],
        col = id % w,
        row = Math.floor(id / w);
      left = Math.min(left, col);
      right = Math.max(right, col);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const a = col + dx,
            b = row + dy;
          if (a < 0 || a >= w || b < 0 || b >= h) continue;
          const next = b * w + a;
          if (mask[next]) {
            mask[next] = 0;
            pixels.push(next);
          }
        }
    }
    const bw = right - left + 1,
      bh = bottom - top + 1;
    if (
      left <= 0 ||
      right >= w - 1 ||
      top <= 0 ||
      bottom >= h - 1 ||
      bh < Math.max(5, h * 0.34) ||
      bw > 1.8 * bh ||
      pixels.length < Math.max(6, bh * 0.7)
    )
      continue;
    regions.push({ left, top, width: bw, height: bh, pixels });
  }
  regions.sort((a, b) => a.left - b.left);
  const segmented = regions.flatMap((region) => {
    const projection = Array<number>(region.width).fill(0);
    for (const pixel of region.pixels)
      projection[(pixel % w) - region.left]++;
    const split = findTwoDigitSplit(projection, region.height);
    if (split === null) return [region];
    const cut = region.left + split;
    const halves = [
      region.pixels.filter((pixel) => pixel % w < cut),
      region.pixels.filter((pixel) => pixel % w >= cut),
    ].map((pixels) => {
      const columns = pixels.map((pixel) => pixel % w);
      const rows = pixels.map((pixel) => Math.floor(pixel / w));
      const left = Math.min(...columns),
        right = Math.max(...columns),
        top = Math.min(...rows),
        bottom = Math.max(...rows);
      return {
        left,
        top,
        width: right - left + 1,
        height: bottom - top + 1,
        pixels,
      };
    });
    return halves.every(
      (half) =>
        half.pixels.length >= Math.max(5, half.height * 0.55) &&
        half.height >= region.height * 0.55,
    )
      ? halves
      : [region];
  });
  if (segmented.length < 1 || segmented.length > 2) return [];
  if (
    segmented.length === 2 &&
    Math.abs(segmented[0].top - segmented[1].top) >
      Math.max(3, Math.min(segmented[0].height, segmented[1].height) * 0.26)
  )
    return [];
  return segmented.map((region) => {
    const img = document.createElement("canvas");
    img.width = region.width;
    img.height = region.height;
    const source = img.getContext("2d")!;
    const raw = source.createImageData(img.width, img.height);
    for (let i = 3; i < raw.data.length; i += 4) raw.data[i] = 255;
    for (const p of region.pixels) {
      const id =
        ((Math.floor(p / w) - region.top) * img.width + (p % w) - region.left) *
        4;
      raw.data[id] = 255;
    }
    source.putImageData(raw, 0, 0);
    const target = document.createElement("canvas");
    target.width = 20;
    target.height = 26;
    const next = target.getContext("2d")!;
    const scale = Math.min(16 / img.width, 22 / img.height);
    const newW = Math.max(1, Math.round(img.width * scale)),
      newH = Math.max(1, Math.round(img.height * scale));
    next.drawImage(
      img,
      Math.floor((20 - newW) / 2),
      Math.floor((26 - newH) / 2),
      newW,
      newH,
    );
    const result = next.getImageData(0, 0, 20, 26).data;
    return Float32Array.from({ length: 520 }, (_, i) => result[i * 4] / 255);
  });
}

function numericBox(
  kill: Evidence | undefined,
  name: Evidence | undefined,
): PreviewBox | undefined {
  if (!kill && !name) return;
  const [a, b, c, d] = (kill ?? name)!.box;
  const x = Math.max(0, (kill ? a : a + c) - 0.009);
  const y = Math.max(0, b - 0.004);
  const box: PreviewBox = [
    x,
    y,
    Math.min(1 - x, (kill ? c : 0.024) + 0.023),
    Math.min(1 - y, d + 0.008),
  ];
  if (name) {
    const [nx, ny, nw, nh] = name.box;
    if (
      Math.abs(y + box[3] / 2 - ny - nh / 2) > Math.min(nh, box[3]) * 0.48 ||
      x + box[2] / 2 < nx + nw * 0.35 ||
      x + box[2] / 2 > nx + nw + 0.075
    )
      return;
  }
  return box;
}
function overlap(a: PreviewBox, b: PreviewBox) {
  const area =
    Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) *
    Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  return area / (a[2] * a[3] + b[2] * b[3] - area || 1);
}
export async function readWithBrowserModels(
  bitmap: ImageBitmap,
  screen: ScreenRead,
  signal: AbortSignal,
  stage: (message: string) => void,
): Promise<ModelRun> {
  stage("Loading recognition models");
  const { ort, detector, digits } = await load();
  signal.throwIfAborted();
  stage("Detecting scoreboard layout");
  const view = document.createElement("canvas");
  view.width = 256;
  view.height = 144;
  const small = view.getContext("2d")!;
  small.drawImage(bitmap, 0, 0, 256, 144);
  const rgba = small.getImageData(0, 0, 256, 144).data;
  const size = 256 * 144;
  const input = Float32Array.from(
    { length: size * 3 },
    (_, i) => rgba[(i % size) * 4 + 2 - Math.floor(i / size)] / 255,
  );
  const output = await detector.run({
    pixels: new ort.Tensor("float32", input, [1, 3, 144, 256]),
  });
  const logits = output.logits.data as Float32Array;
  const geometry = output.geometry.data as Float32Array;
  const grid = 32 * 18;
  const rows: { box: PreviewBox; score: number }[] = [];
  for (let i = 0; i < grid; i++) {
    const score = 1 / (1 + Math.exp(-logits[3 * grid + i]));
    if (score < 0.38) continue;
    const [dx, dy, w, h] = Array.from(
      { length: 4 },
      (_, c) => geometry[(12 + c) * grid + i],
    );
    const centerX = ((i % 32) + dx) / 32,
      centerY = (Math.floor(i / 32) + dy) / 18;
    const left = centerX > 0.23 && centerX < 0.43;
    const right = centerX > 0.6 && centerX < 0.8;
    if (
      (!left && !right) ||
      centerY <= 0.23 ||
      centerY >= 0.875 ||
      h <= 0.045 ||
      h >= 0.165 ||
      w <= (left ? 0.24 : 0.19) ||
      w >= (left ? 0.52 : 0.46)
    )
      continue;
    rows.push({ box: [centerX - w / 2, centerY - h / 2, w, h], score });
  }
  const detected: PreviewBox[] = [];
  for (const row of rows.sort((a, b) => b.score - a.score))
    if (!detected.some((b) => overlap(row.box, b) > 0.35))
      detected.push(row.box);
  const detectorRows = detected.length;
  if (
    bitmap.width / bitmap.height < 1.65 ||
    bitmap.width / bitmap.height > 2.25 ||
    !detectorRows
  )
    return { screen, detectorRows, numericReadings: 0 };
  stage("Checking player kill regions");
  const original = document.createElement("canvas");
  original.width = bitmap.width;
  original.height = bitmap.height;
  const ctx = original.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const candidates = screen.groups.flatMap((g) =>
    g.rows.map((row) => ({
      row,
      box: numericBox(row.kills ?? row.alternateKills?.[0], row.name),
    })),
  );
  let numericReadings = 0;
  for (const [i, item] of candidates.entries()) {
    signal.throwIfAborted();
    const box = item.box;
    if (
      !box ||
      candidates.some(
        (other, j) => j !== i && other.box && overlap(box, other.box) > 0.57,
      )
    )
      continue;
    const components = glyphs(ctx, box);
    if (!components.length) continue;
    const votes: { text: string; confidence: number }[] = [];
    for (const model of digits) {
      let text = "",
        confidence = 1;
      for (const component of components) {
        signal.throwIfAborted();
        const result = await model.run({
          pixels: new ort.Tensor("float32", component, [1, 1, 26, 20]),
        });
        const scores = Object.values(result)[0].data as Float32Array;
        const peak = Math.max(...scores);
        const index = scores.indexOf(peak);
        text += index;
        confidence = Math.min(
          confidence,
          1 / scores.reduce((sum, v) => sum + Math.exp(v - peak), 0),
        );
      }
      if (confidence >= 0.87) votes.push({ text, confidence });
    }
    if (votes.length !== digits.length) continue;
    if (votes[0].text === votes[1].text) numericReadings++;
    item.row.alternateKills = [
      ...(item.row.alternateKills ?? []),
      ...votes.map((v) => ({ ...v, confidence: v.confidence * 100, box })),
    ];
  }
  original.width = original.height = 1;
  return { screen, detectorRows, numericReadings };
}
