import type { Evidence, ScreenRead } from "./layout-evidence";

type Box = Evidence["box"];
type Region = { box: Box; digit?: boolean; gold?: boolean };

export async function readFreeFireScreen(
  file: Blob,
  kind: ScreenRead["kind"],
  progress: (message: string) => void,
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
          : (red + green + blue) / 3 > (isolated ? 87 : 133);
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

  try {
    progress("Reading slot and placement regions");
    if (kind === "lobby") {
      const cards = [0, 1, 2, 3].map((i) => ({
        x: i % 2 ? 0.697 : 0.398,
        y: i < 2 ? 0.185 : 0.469,
      }));
      const labels = await read(
        cards.map(({ x, y }) => ({
          box: [x, y + 0.106, 0.034, 0.061],
          digit: true,
        })),
        true,
      );
      const names = await read(
        cards.flatMap(({ x, y }) =>
          Array.from({ length: 4 }, (_, i) => ({
            box: [x + 0.06, y + 0.014 + i * 0.071, 0.203, 0.048],
          })),
        ),
      );
      return {
        kind,
        groups: labels.flatMap((label, index) => {
          const number = Number(label?.text);
          if (number < 1 || number > 12 || !Number.isInteger(number)) return [];
          return [
            {
              number,
              rows: names
                .slice(index * 4, index * 4 + 4)
                .map((name) => ({ name })),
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
    // Scan right-panel labels at several offsets because this panel scrolls.
    const scanned = await read(
      Array.from({ length: 23 }, (_, i) => ({
        box: [0.563, 0.223 + i * 0.028, 0.034, 0.047],
        digit: true,
      })),
    );
    for (const label of scanned) {
      const number = Number(label?.text);
      if (!label || number < 6 || number > 12 || label.confidence < 65)
        continue;
      const top = label.box[1] + 0.023 - 0.053;
      if (
        top < 0.216 ||
        top > 0.76 ||
        placements.some(
          (group) =>
            group.number === number ||
            (group.right && Math.abs(group.top - top) < 0.06),
        )
      )
        continue;
      placements.push({ number, top, right: true });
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
        return { name, kills };
      }),
    );
    progress("Reading player names and eliminations");
    const names = await read(cells.map((cell) => cell.name));
    const killRegions = cells.map((cell) => cell.kills);
    const kills = await read(killRegions, true);
    progress("Cross-checking elimination digit crops");
    const alternateKills = await read(killRegions, true, true);
    return {
      kind,
      groups: placements.map(({ number }, i) => ({
        number,
        rows: cells.slice(i * 4, i * 4 + 4).map((_, j) => {
          const index = i * 4 + j;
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
