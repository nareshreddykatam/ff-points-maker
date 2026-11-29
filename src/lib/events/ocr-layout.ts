import type { Evidence, ScreenRead } from "./layout-evidence";
import {
  recoverObservedPlacements,
  type PlacementLabelSample,
} from "./placement-recovery";
import { normalizeNameShape } from "./visual-identity";

type Box = Evidence["box"];
export type NameDiagnostic = {
  slot: number | null;
  position: number;
  variant: "contrast" | "threshold";
  original: string;
  processed?: string;
  text?: string;
  confidence?: number;
  characters?: { text: string; confidence: number }[];
  issue?: string;
};
type Region = { box: Box; digit?: boolean; gold?: boolean };

// Narrow, repeated tall strokes are independent evidence for the only
// double repeated digit in the supported slot range (11).
function repeatedLobbyOne(
  image: ImageBitmap,
  x: number,
  y: number,
): Evidence | undefined {
  const box: Box = [x + 0.005, y + 0.128, 0.025, 0.05];
  const [left, top, width, height] = box;
  const crop = document.createElement("canvas");
  crop.width = Math.round(width * image.width);
  crop.height = Math.round(height * image.height);
  const ctx = crop.getContext("2d", { willReadFrequently: true });
  if (!ctx || crop.width < 10 || crop.height < 10) return;
  ctx.drawImage(
    image,
    left * image.width,
    top * image.height,
    width * image.width,
    height * image.height,
    0,
    0,
    crop.width,
    crop.height,
  );
  const pixels = ctx.getImageData(0, 0, crop.width, crop.height).data;
  const counts = Array.from({ length: crop.width }, (_, i) => {
    let count = 0;
    for (let row = 0; row < crop.height; row++) {
      const p = (row * crop.width + i) * 4;
      if ((pixels[p] + pixels[p + 1] + pixels[p + 2]) / 3 > 106) count++;
    }
    return count;
  });
  const runs: number[][] = [];
  for (const [i, count] of counts.entries()) {
    if (count < crop.height * 0.36) continue;
    const last = runs.at(-1);
    if (last && last.at(-1) === i - 1) last.push(i);
    else runs.push([i]);
  }
  if (runs.length !== 2) return;
  const [a, b] = runs;
  const gap = b[0] - a.at(-1)! - 1;
  if (
    gap < crop.width * 0.07 ||
    gap > crop.width * 0.31 ||
    a.length > crop.width * 0.2 ||
    b.length > crop.width * 0.2 ||
    Math.abs(a.length - b.length) > Math.max(1, crop.width * 0.05)
  )
    return;
  const peaks = runs.map((run) => Math.max(...run.map((i) => counts[i])));
  if (
    peaks.some((peak) => peak < crop.height * 0.47) ||
    Math.abs(peaks[0] - peaks[1]) > crop.height * 0.15
  )
    return;
  return { text: "11", confidence: 0, box };
}

function repeatedDoubleOne(
  image: ImageBitmap,
  box: Box,
): boolean {
  const [left, top, width] = box;
  // Rank scans are intentionally short. Extend the glyph crop downward so
  // antialiased strokes that begin near a scan boundary are still measured.
  const height = 0.07;
  const crop = document.createElement("canvas");
  crop.width = Math.round(width * image.width);
  crop.height = Math.round(height * image.height);
  const ctx = crop.getContext("2d", { willReadFrequently: true });
  if (!ctx || crop.width < 12 || crop.height < 10) return false;
  ctx.drawImage(
    image,
    left * image.width,
    top * image.height,
    width * image.width,
    height * image.height,
    0,
    0,
    crop.width,
    crop.height,
  );
  const pixels = ctx.getImageData(0, 0, crop.width, crop.height).data;
  const counts = Array.from({ length: crop.width }, (_, x) => {
    let count = 0;
    for (let y = 0; y < crop.height; y++) {
      const i = (y * crop.width + x) * 4;
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if ((r + g + b) / 3 > 112 && Math.max(r, g, b) - Math.min(r, g, b) < 115)
        count++;
    }
    return count;
  });
  const runs: number[][] = [];
  for (const [x, count] of counts.entries()) {
    if (count < crop.height * 0.25) continue;
    const last = runs.at(-1);
    if (last && last.at(-1) === x - 1) last.push(x);
    else runs.push([x]);
  }
  if (runs.length !== 2) return false;
  const [first, second] = runs;
  const gap = second[0] - first.at(-1)! - 1;
  const peaks = runs.map((run) => Math.max(...run.map((x) => counts[x])));
  return (
    gap >= crop.width * 0.035 &&
    gap <= crop.width * 0.34 &&
    runs.every((run) => run.length <= crop.width * 0.23) &&
    peaks.every((peak) => peak >= crop.height * 0.3) &&
    Math.abs(peaks[0] - peaks[1]) <= crop.height * 0.25
  );
}

function nameShape(image: ImageBitmap, box: Box): number[] {
  const [x, y, w, h] = box;
  const width = Math.max(1, Math.round(w * image.width));
  const height = Math.max(1, Math.round(h * image.height));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [];
  context.drawImage(
    image,
    x * image.width,
    y * image.height,
    w * image.width,
    h * image.height,
    0,
    0,
    width,
    height,
  );
  const rgba = context.getImageData(0, 0, width, height).data;
  const gray = new Uint8Array(width * height);
  const histogram = Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) {
    const offset = i * 4;
    const value = Math.round(
      (rgba[offset] + rgba[offset + 1] + rgba[offset + 2]) / 3,
    );
    gray[i] = value;
    histogram[value]++;
  }
  let bright = 255;
  let count = 0;
  while (bright > 65 && count < gray.length * 0.025)
    count += histogram[bright--];
  const threshold = Math.max(72, Math.round(bright * 0.64));
  let left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (let i = 0; i < gray.length; i++) {
    if (gray[i] < threshold) continue;
    const col = i % width;
    const row = Math.floor(i / width);
    left = Math.min(left, col);
    top = Math.min(top, row);
    right = Math.max(right, col);
    bottom = Math.max(bottom, row);
  }
  return normalizeNameShape(gray, width, height, threshold, {
    left,
    top,
    right,
    bottom,
  });
}

function eliminationSignature(image: ImageBitmap, boxes: Box[]): number[][] {
  const canvas = document.createElement("canvas");
  canvas.width = 12;
  canvas.height = 16;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  return boxes.map(([x, y, w, h]) => {
    ctx.clearRect(0, 0, 12, 16);
    ctx.drawImage(
      image,
      x * image.width,
      y * image.height,
      w * image.width,
      h * image.height,
      0,
      0,
      12,
      16,
    );
    const rgba = ctx.getImageData(0, 0, 12, 16).data;
    return Array.from({ length: 16 }, (_, row) => {
      let line = 0;
      for (let col = 0; col < 12; col++) {
        const p = (row * 12 + col) * 4;
        if (
          rgba[p] > 142 &&
          rgba[p + 1] > 102 &&
          rgba[p] - rgba[p + 2] > 58 &&
          rgba[p + 1] - rgba[p + 2] > 39
        )
          line |= 1 << col;
      }
      return line;
    });
  });
}

export async function readFreeFireScreen(
  file: Blob,
  kind: ScreenRead["kind"],
  progress: (message: string) => void,
  diagnostic?: (entry: NameDiagnostic) => void,
): Promise<ScreenRead> {
  const { createWorker, PSM } = await import("tesseract.js");
  const assets = location.origin + "/ocr-assets";
  const image = await createImageBitmap(file);
  const worker = await createWorker("eng", 1, {
    workerPath: assets + "/worker.min.js",
    corePath: assets,
    langPath: assets,
    workerBlobURL: false,
  }).catch((error) => {
    image.close();
    throw error;
  });

  async function read(regions: Region[], isolated = false, alternate = false) {
    if (!regions.length) return [];
    const digits = regions[0].digit;
    const lineHeight = 72;
    const canvas = document.createElement("canvas");
    canvas.width = 760;
    canvas.height = lineHeight * regions.length;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Image processing is unavailable.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [index, region] of regions.entries()) {
      const [x, y, w, h] = region.box;
      const width = Math.min(
        730,
        Math.round((w * image.width * 42) / (h * image.height)),
      );
      if (width < 1) continue;
      const top = index * lineHeight + 14;
      ctx.drawImage(
        image,
        x * image.width,
        y * image.height,
        w * image.width,
        h * image.height,
        14,
        top,
        width,
        42,
      );
      const pixels = ctx.getImageData(14, top, width, 42);
      for (let offset = 0; offset < pixels.data.length; offset += 4) {
        const red = pixels.data[offset],
          green = pixels.data[offset + 1],
          blue = pixels.data[offset + 2];
        const ink = region.gold
          ? red > (alternate ? 150 : 132) &&
            green > (alternate ? 110 : 91) &&
            red - blue > (alternate ? 69 : 54) &&
            green - blue > (alternate ? 48 : 36)
          : (red + green + blue) / 3 >
            (isolated ? (alternate ? 105 : 87) : 133);
        pixels.data.fill(ink ? 0 : 255, offset, offset + 3);
      }
      ctx.putImageData(pixels, 14, top);
    }
    await worker.setParameters({
      tessedit_pageseg_mode: isolated ? PSM.SINGLE_LINE : PSM.SPARSE_TEXT,
      tessedit_char_whitelist: digits ? "0123456789" : "",
    });
    if (isolated) {
      const results: (Evidence | undefined)[] = [];
      for (const [index, { box }] of regions.entries()) {
        const { data } = await worker.recognize(canvas, {
          rectangle: {
            left: 0,
            width: 90,
            top: index * lineHeight,
            height: lineHeight,
          },
        });
        const value = data.text.trim();
        results.push(
          /^\d{1,2}$/.test(value)
            ? { box, text: value, confidence: data.confidence }
            : undefined,
        );
      }
      return results;
    }
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    const words = (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        paragraph.lines.flatMap((line) => line.words),
      ),
    );
    return regions.map(({ box }, index): Evidence | undefined => {
      const tokens = words
        .filter(
          ({ bbox }) =>
            Math.floor((bbox.y0 + bbox.y1) / (2 * lineHeight)) === index,
        )
        .sort((a, b) => a.bbox.x0 - b.bbox.x0);
      const text = tokens
        .map((word) => word.text)
        .join(digits ? "" : " ")
        .trim();
      if (!text || (digits && !/^\d{1,2}$/.test(text))) return undefined;
      return {
        box,
        text,
        confidence: Math.min(...tokens.map((word) => word.confidence)),
      };
    });
  }

  async function readName(
    region: Region,
    variant: "contrast" | "threshold",
    slot: number | null,
    position: number,
  ): Promise<Evidence | undefined> {
    const [x, y, w, h] = region.box;
    const crop = document.createElement("canvas");
    crop.height = 56;
    crop.width = Math.round(
      (crop.height * w * image.width) / (h * image.height),
    );
    const ctx = crop.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(
      image,
      x * image.width,
      y * image.height,
      w * image.width,
      h * image.height,
      0,
      0,
      crop.width,
      crop.height,
    );
    const original = diagnostic ? crop.toDataURL() : "";
    const report = (entry: Partial<NameDiagnostic>) =>
      diagnostic?.({ slot, position, variant, original, ...entry });
    const pixels = ctx.getImageData(0, 0, crop.width, crop.height);
    const histogram = Array<number>(256).fill(0);
    const gray = new Uint8Array(pixels.data.length / 4);
    for (let i = 0; i < gray.length; i++) {
      const p = i * 4;
      const value = Math.round(
        (pixels.data[p] + pixels.data[p + 1] + pixels.data[p + 2]) / 3,
      );
      gray[i] = value;
      histogram[value]++;
    }
    let bright = 255;
    let count = 0;
    while (bright > 80 && count < gray.length * 0.025)
      count += histogram[bright--];
    if (bright < 104) {
      report({ issue: "Insufficient bright text contrast" });
      return;
    }
    const threshold = Math.max(85, Math.round(bright * 0.65));
    let left = crop.width,
      top = crop.height,
      right = -1,
      bottom = -1;
    for (let i = 0; i < gray.length; i++) {
      const col = i % crop.width,
        row = Math.floor(i / crop.width);
      if (gray[i] >= threshold) {
        left = Math.min(left, col);
        right = Math.max(right, col);
        top = Math.min(top, row);
        bottom = Math.max(bottom, row);
      }
      const value =
        variant === "threshold"
          ? gray[i] >= threshold
            ? 0
            : 255
          : Math.round(
              255 *
                Math.min(
                  1,
                  Math.max(0, (bright - gray[i]) / (bright - threshold)),
                ),
            );
      pixels.data.fill(value, i * 4, i * 4 + 3);
    }
    if (
      right - left < 8 ||
      bottom - top < 7 ||
      bottom - top > crop.height * 0.85
    ) {
      report({
        issue: "Text bounds empty or dominated by background and border",
      });
      return;
    }
    ctx.putImageData(pixels, 0, 0);
    const line = document.createElement("canvas");
    line.width = right - left + 25;
    line.height = bottom - top + 25;
    const out = line.getContext("2d");
    if (!out) return;
    out.fillStyle = "white";
    out.fillRect(0, 0, line.width, line.height);
    out.drawImage(
      crop,
      left,
      top,
      right - left + 1,
      bottom - top + 1,
      12,
      12,
      right - left + 1,
      bottom - top + 1,
    );
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
    });
    const { data } = await worker.recognize(
      line,
      {},
      diagnostic ? { blocks: true } : {},
    );
    const text = data.text.trim().replace(/\s+/g, " ");
    report({
      processed: diagnostic ? line.toDataURL() : undefined,
      text,
      confidence: data.confidence,
      characters: data.blocks?.flatMap((block) =>
        block.paragraphs.flatMap((paragraph) =>
          paragraph.lines.flatMap((line) =>
            line.words.flatMap((word) =>
              word.symbols.map((symbol) => ({
                text: symbol.text,
                confidence: symbol.confidence,
              })),
            ),
          ),
        ),
      ),
    });
    if (!/[\p{L}\p{N}]{2}/u.test(text)) return;
    return {
      text,
      confidence: data.confidence,
      visualSignature: normalizeNameShape(gray, crop.width, crop.height, threshold, {
        left,
        top,
        right,
        bottom,
      }),
      box: [
        x + (w * left) / crop.width,
        y + (h * top) / crop.height,
        (w * (right - left + 1)) / crop.width,
        (h * (bottom - top + 1)) / crop.height,
      ] as Box,
    };
  }

  try {
    progress("Reading slot and placement regions");
    if (kind === "lobby") {
      const cards = [0, 1, 2, 3].map((i) => ({
        x: i % 2 ? 0.697 : 0.398,
        y: i < 2 ? 0.185 : 0.469,
      }));
      const variants: (Evidence | undefined)[][] = [];
      for (const [offset, height, alternate] of [
        [0.106, 0.061, false],
        [0.076, 0.12, false],
        [0.085, 0.092, true],
        [0.126, 0.065, false],
        [0.133, 0.043, true],
      ] as const) {
        variants.push(
          await read(
            cards.map(({ x, y }) => ({
              box: [x, y + offset, 0.036, height],
              digit: true,
            })),
            true,
            alternate,
          ),
        );
      }
      const candidates = cards.map((_, index) =>
        variants.flatMap((items) => items[index] ?? []),
      );
      const starts = [1, 3, 5, 7, 9]
        .map((first) => ({
          first,
          support: candidates.filter((values, index) =>
            values.some((value) => Number(value.text) === first + index),
          ).length,
        }))
        .sort((a, b) => b.support - a.support);
      const first =
        starts[0].support >= 2 && starts[0].support > starts[1].support
          ? starts[0].first
          : null;
      const labels = candidates.map((values, index) => {
        const options =
          first === null
            ? values
            : values.filter((value) => Number(value.text) === first + index);
        if (
          !options.length &&
          first !== null &&
          first + index === 11 &&
          starts[0].support >= 3
        ) {
          return repeatedLobbyOne(image, cards[index].x, cards[index].y);
        }
        if (new Set(options.map((value) => value.text)).size !== 1)
          return undefined;
        return options.sort((a, b) => b.confidence - a.confidence)[0];
      });
      const regions = cards.flatMap(({ x, y }) =>
        Array.from({ length: 4 }, (_, i) => ({
          box: [x + 0.06, y + 0.014 + i * 0.071, 0.203, 0.048] as Box,
        })),
      );
      const names = await read(regions);
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: "",
      });
      const variantsByRow: Evidence[][] = [];
      for (const [index, region] of regions.entries()) {
        // The scrolling spectator footer can cover the bottom-left card.
        const footer = index === 11 ? 0.735 : 1;
        const [x, y, w, h] = region.box;
        const clipped = { box: [x, y, w, Math.min(h, footer - y)] as Box };
        if (clipped.box[3] < 0.021) {
          variantsByRow.push([]);
          continue;
        }
        const slot = Number(labels[Math.floor(index / 4)]?.text) || null;
        const contrast = await readName(
          clipped,
          "contrast",
          slot,
          (index % 4) + 1,
        );
        const threshold = await readName(
          clipped,
          "threshold",
          slot,
          (index % 4) + 1,
        );
        variantsByRow.push(
          [contrast, threshold].filter((name): name is Evidence => !!name),
        );
        if (index === 11) names[index] = undefined;
      }
      return {
        kind,
        groups: labels.flatMap((label, index) => {
          const number = Number(label?.text);
          if (number < 1 || number > 12 || !Number.isInteger(number)) return [];
          return [
            {
              number,
              rows: names.slice(index * 4, index * 4 + 4).map((name, row) => ({
                name,
                alternateNames: variantsByRow[index * 4 + row],
              })),
            },
          ];
        }),
      };
    }
    const placements = Array.from({ length: 5 }, (_, i) => ({
      number: i + 1,
      top: 0.231 + i * 0.131,
      right: false,
    }));
    // Read the independent scrolling column twice. Full-height score rows
    // are only proposed when the label is supported by an observed OCR crop.
    const rankRegions = Array.from({ length: 32 }, (_, index) => ({
      // Search the complete right panel. Its visible rows can be scrolled or
      // clipped at the bottom, so a fixed upper crop misses lower placements.
      box: [0.563, 0.17 + index * 0.025, 0.035, 0.047] as Box,
      digit: true,
    }));
    const sparseRanks = await read(rankRegions);
    const isolatedRanks = await read(rankRegions, true, true);
    const rankObservations = rankRegions.flatMap((region, index) => {
      const samples: PlacementLabelSample[] = ([
        [sparseRanks[index], "sparse"],
        [isolatedRanks[index], "isolated"],
      ] as const).flatMap(([value, source]) =>
        value
          ? [{
              text: value.text,
              confidence: value.confidence,
              scanTop: region.box[1],
              source,
            }]
          : [],
      );
      const numericRank = samples.some(
        (sample) => /^(?:[6-9]|1[0-2])$/.test(sample.text),
      );
      if (!numericRank && repeatedDoubleOne(image, region.box))
        samples.push({
          text: "11",
          confidence: 90,
          scanTop: region.box[1],
          source: "visual",
        });
      return samples;
    });
    const placementCandidates = recoverObservedPlacements(
      rankObservations,
      placements.map(({ number }) => number),
    );
    for (const candidate of placementCandidates) {
      if (candidate.accepted)
        placements.push({ number: candidate.number, top: candidate.top, right: true });
    }
    const cells = placements.flatMap(({ top, right }) =>
      [0, 1, 2, 3].map((i) => {
        const y = top + 0.011 + Math.floor(i / 2) * (right ? 0.044 : 0.052);
        const alternate = Boolean(i % 2);
        const start = right
          ? alternate
            ? 0.8
            : 0.602
          : alternate
            ? 0.337
            : 0.11;
        const kill = right
          ? alternate
            ? 0.884
            : 0.712
          : alternate
            ? 0.45
            : 0.224;
        const name: Region = { box: [start, y, kill - start, 0.036] };
        const kills: Region = {
          box: [kill, y, right ? 0.024 : 0.017, 0.036],
          digit: true,
          gold: true,
        };
        return {
          name,
          kills,
          visible: !right || (y >= 0.222 && y + 0.036 <= 0.98),
        };
      }),
    );
    progress("Reading player names and eliminations");
    const nameRegions = cells.map((cell) => cell.name);
    const names = await read(nameRegions);
    for (const [index, evidence] of names.entries()) {
      if (evidence)
        evidence.visualSignature = nameShape(image, nameRegions[index].box);
    }
    const killRegions = cells.map((cell) => cell.kills);
    const kills = await read(killRegions, true);
    progress("Cross-checking elimination digit crops");
    const alternateKills = await read(killRegions, true, true);
    return {
      kind,
      signature: eliminationSignature(
        image,
        killRegions.slice(0, 20).map((region) => region.box),
      ),
      placementCandidates,
      rankObservations,
      groups: placements.map(({ number }, i) => ({
        number,
        rows: cells.slice(i * 4, i * 4 + 4).map((_, j) => {
          const index = i * 4 + j;
          if (!cells[index].visible) return {};
          const primary = kills[index];
          const alternative = alternateKills[index];
          return {
            name: names[index],
            kills: primary,
            alternateKills: alternative ? [alternative] : [],
          };
        }),
      })),
    };
  } finally {
    image.close();
    await worker.terminate();
  }
}
