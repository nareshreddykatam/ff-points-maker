import type { Extraction, Word } from "./recognition";

const centerX = (word: Word) => (word.bbox.x0 + word.bbox.x1) / 2;
const centerY = (word: Word) => (word.bbox.y0 + word.bbox.y1) / 2;

function digitCrop(
  canvas: HTMLCanvasElement,
  left: number,
  top: number,
  width: number,
  height: number,
) {
  const crop = document.createElement("canvas");
  crop.width = width + 32;
  crop.height = height + 32;
  const ctx = crop.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, crop.width, crop.height);
  ctx.drawImage(canvas, left, top, width, height, 16, 16, width, height);
  const image = ctx.getImageData(16, 16, width, height);
  const values = image.data;
  let overall = 0;
  for (let i = 0; i < values.length; i += 4) overall += values[i];
  const dark = overall / (values.length / 4) < 127;
  let xmin = width,
    xmax = -1,
    ymin = height,
    ymax = -1;
  for (let i = 0; i < values.length; i += 4) {
    const light = values[i] > 128;
    const tone = light === dark ? 0 : 255;
    values[i] = tone;
    values[i + 1] = tone;
    values[i + 2] = tone;
    if (tone === 0) {
      const pixel = i / 4,
        x = pixel % width,
        y = Math.floor(pixel / width);
      xmin = Math.min(x, xmin);
      xmax = Math.max(x, xmax);
      ymin = Math.min(y, ymin);
      ymax = Math.max(y, ymax);
    }
  }
  ctx.putImageData(image, 16, 16);
  if (xmax - xmin < 3 || ymax - ymin < 5) return null;
  const target = document.createElement("canvas");
  const glyphWidth = xmax - xmin + 1,
    glyphHeight = ymax - ymin + 1;
  const scale = 64 / glyphHeight;
  target.width = Math.ceil(glyphWidth * scale) + 24;
  target.height = 88;
  const normalized = target.getContext("2d");
  if (!normalized) return null;
  normalized.fillStyle = "#fff";
  normalized.fillRect(0, 0, target.width, target.height);
  normalized.drawImage(
    crop,
    xmin + 16,
    ymin + 16,
    glyphWidth,
    glyphHeight,
    12,
    12,
    glyphWidth * scale,
    64,
  );
  return target;
}

export async function extractScreenshot(
  file: Blob,
  progress: (text: string) => void,
): Promise<Extraction> {
  const { createWorker, PSM } = await import("tesseract.js");
  const assets = location.origin + "/ocr-assets";
  const worker = await createWorker("eng", 1, {
    workerPath: assets + "/worker.min.js",
    corePath: assets,
    langPath: assets,
    workerBlobURL: false,
    logger: (event) =>
      progress(`${event.status} · ${Math.round(event.progress * 100)}%`),
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const image = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    const scale = Math.min(2, 2000 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing is unavailable.");
    ctx.filter = "grayscale(100%) contrast(145%)";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const result = await worker.recognize(
      canvas,
      {},
      { blocks: true, text: true },
    );
    const words = (result.data.blocks ?? [])
      .flatMap((block) =>
        block.paragraphs.flatMap((para) =>
          para.lines.flatMap((line) =>
            line.words.map(({ text, confidence, bbox }) => ({
              text,
              confidence,
              bbox,
            })),
          ),
        ),
      )
      .slice(0, 2000);
    // Sparse text mode can omit isolated score cells. Recover them only under
    // an actual kill column header and keep the crop as evidence.
    const headers = words.filter((word) =>
      /^(kills?|eliminations?|frags?)$/i.test(word.text),
    );
    if (headers.length) {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: "0123456789",
      });
      let attempts = 0;
      for (const header of headers.slice(0, 3)) {
        const center = centerX(header),
          height = header.bbox.y1 - header.bbox.y0;
        const rows: Word[] = [];
        for (const word of words) {
          const cy = centerY(word);
          if (
            cy < centerY(header) + height ||
            word.bbox.x1 >= header.bbox.x0 ||
            !/[\p{L}]{2}/u.test(word.text)
          )
            continue;
          if (
            !rows.some((item) => Math.abs(centerY(item) - cy) < height * 0.65)
          )
            rows.push(word);
        }
        for (const row of rows) {
          const cy = centerY(row);
          if (
            words.some(
              (word) =>
                /^\d{1,2}$/.test(word.text) &&
                Math.abs(centerX(word) - center) <
                  header.bbox.x1 - header.bbox.x0 &&
                Math.abs(centerY(word) - cy) < height * 0.5,
            )
          )
            continue;
          if (++attempts > 40) break;
          const left = Math.max(
            0,
            Math.floor(center - (header.bbox.x1 - header.bbox.x0) * 0.7),
          );
          const right = Math.min(
            canvas.width,
            Math.ceil(center + (header.bbox.x1 - header.bbox.x0) * 0.7),
          );
          const top = Math.max(0, Math.floor(row.bbox.y0 - height * 0.22));
          const bottom = Math.min(
            canvas.height,
            Math.ceil(row.bbox.y1 + height * 0.2),
          );
          if (right - left < 8 || bottom - top < 8) continue;
          const cell = digitCrop(canvas, left, top, right - left, bottom - top);
          if (!cell) continue;
          let read = await worker.recognize(cell);
          if (!/^\d{1,2}$/.test(read.data.text.trim()) && cell.width < 80) {
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SINGLE_CHAR,
            });
            read = await worker.recognize(cell);
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SINGLE_LINE,
            });
          }
          const digits = read.data.text.trim();
          if (/^\d{1,2}$/.test(digits))
            words.push({
              text: digits,
              confidence: read.data.confidence,
              bbox: { x0: left, x1: right, y0: row.bbox.y0, y1: row.bbox.y1 },
            });
        }
      }
    }
    return {
      text: String(result.data.text ?? "").slice(0, 50000),
      confidence: Number(result.data.confidence ?? 0),
      words: words.map((word) => ({
        ...word,
        bbox: {
          x0: Math.round(word.bbox.x0 / scale),
          x1: Math.round(word.bbox.x1 / scale),
          y0: Math.round(word.bbox.y0 / scale),
          y1: Math.round(word.bbox.y1 / scale),
        },
      })),
    };
  } finally {
    await worker.terminate();
  }
}
