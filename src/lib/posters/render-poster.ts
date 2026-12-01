import { validateMapping, type DetectedMapping } from "./detect-table";

export type PosterRow = {
  rank: number;
  team: string;
  kills: number;
  points: number;
};
export type RenderErrorCode =
  | "INVALID_MAPPING"
  | "INSUFFICIENT_ROWS"
  | "IMAGE_LOAD_FAILED"
  | "CANVAS_UNAVAILABLE"
  | "FONT_UNAVAILABLE"
  | "TEXT_OVERFLOW"
  | "PNG_EXPORT_FAILED";
export class PosterRenderError extends Error {
  constructor(
    public code: RenderErrorCode,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "PosterRenderError";
  }
}
export type RenderOptions = DetectedMapping & {
  fontFamily?: string;
  fontWeight?: number;
  color?: string;
  minFontSize?: number;
};

export async function renderPoster(
  src: string | Blob,
  mapping: RenderOptions,
  rows: PosterRow[],
): Promise<Blob> {
  let bitmap: ImageBitmap | undefined;
  let image: HTMLImageElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    if (!Array.isArray(rows) || rows.length > mapping.rows)
      throw new PosterRenderError(
        "INSUFFICIENT_ROWS",
        `Template capacity is ${mapping.rows}; ${rows.length} rows were requested.`,
      );
    const invalid = validateMapping(mapping, 1, 1);
    if (invalid) throw new PosterRenderError("INVALID_MAPPING", invalid);
    if (src instanceof Blob) bitmap = await createImageBitmap(src);
    else {
      image = new Image();
      image.crossOrigin = "anonymous";
      image.src = src;
      try {
        await image.decode();
      } catch {
        throw new PosterRenderError(
          "IMAGE_LOAD_FAILED",
          "The template image could not be decoded.",
        );
      }
    }
    const W = bitmap?.width ?? image?.naturalWidth ?? 0,
      H = bitmap?.height ?? image?.naturalHeight ?? 0;
    if (
      !Number.isInteger(W) ||
      !Number.isInteger(H) ||
      W < 160 ||
      H < 120 ||
      W * H > 40_000_000
    )
      throw new PosterRenderError(
        "IMAGE_LOAD_FAILED",
        "Template dimensions are invalid or too large.",
        { width: W, height: H },
      );
    const mapError = validateMapping(mapping, W, H);
    if (mapError) throw new PosterRenderError("INVALID_MAPPING", mapError);
    for (const [i, row] of rows.entries())
      if (
        !Number.isSafeInteger(row.rank) ||
        !Number.isSafeInteger(row.kills) ||
        !Number.isFinite(row.points) ||
        typeof row.team !== "string" ||
        !row.team.trim()
      )
        throw new PosterRenderError(
          "TEXT_OVERFLOW",
          "Every row needs a team name and valid numeric values.",
          { row: i + 1 },
        );
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx)
      throw new PosterRenderError(
        "CANVAS_UNAVAILABLE",
        "Canvas is unavailable.",
      );
    if (bitmap) ctx.drawImage(bitmap, 0, 0);
    else if (image) ctx.drawImage(image, 0, 0);
    const family = mapping.fontFamily ?? "Inter";
    const weight = mapping.fontWeight ?? 700;
    if (document.fonts && family !== "system-ui") {
      const loaded = await document.fonts.load(
        `${weight} 16px "${family.replace(/["\\]/g, "")}"`,
      );
      if (!loaded.length && !document.fonts.check(`16px "${family}"`))
        throw new PosterRenderError(
          "FONT_UNAVAILABLE",
          `Font ${family} is unavailable.`,
        );
    }
    const rowH = ((mapping.bottom - mapping.top) * H) / mapping.rows;
    const maxSize = Math.floor(rowH * 0.55),
      min = mapping.minFontSize ?? 10;
    ctx.fillStyle = mapping.color ?? "#ffffff";
    ctx.textBaseline = "middle";
    rows.forEach((row, i) => {
      const cy = mapping.top * H + rowH * (i + 0.5);
      for (const col of mapping.columns) {
        const text = String(row[col.key]);
        const pad = Math.max(4, W * 0.004);
        const available = col.width * W - pad * 2;
        let size = maxSize;
        for (; size >= min; size--) {
          ctx.font = `${weight} ${size}px "${family}"`;
          if (ctx.measureText(text).width <= available) break;
        }
        if (size < min)
          throw new PosterRenderError(
            "TEXT_OVERFLOW",
            `Text does not fit the ${col.key} column at the minimum readable size.`,
            { row: i + 1, value: text, column: col.key, minimumFontSize: min },
          );
        ctx.font = `${weight} ${size}px "${family}"`;
        const align = col.align ?? (col.key === "team" ? "left" : "center");
        ctx.textAlign = align;
        const x =
          align === "left"
            ? col.x * W + pad
            : align === "right"
              ? (col.x + col.width) * W - pad
              : (col.x + col.width / 2) * W;
        const metrics = ctx.measureText(text);
        const height =
          (metrics.actualBoundingBoxAscent ?? size * 0.8) +
          (metrics.actualBoundingBoxDescent ?? size * 0.2);
        if (height > rowH * 0.88)
          throw new PosterRenderError(
            "TEXT_OVERFLOW",
            "Text is taller than the mapped row.",
            { row: i + 1, column: col.key },
          );
        ctx.fillText(text, x, cy);
      }
    });
    return await new Promise<Blob>((resolve, reject) =>
      canvas!.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(
                new PosterRenderError(
                  "PNG_EXPORT_FAILED",
                  "Could not create PNG.",
                ),
              ),
        "image/png",
      ),
    );
  } finally {
    bitmap?.close();
    image?.removeAttribute("src");
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
