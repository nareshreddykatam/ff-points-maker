export type RawImage = {
  data: ArrayLike<number>;
  width: number;
  height: number;
};
export type TemplateColumn = {
  key: "rank" | "team" | "kills" | "points";
  x: number;
  width: number;
  align?: "left" | "center" | "right";
};
export type DetectedMapping = {
  rows: number;
  top: number;
  bottom: number;
  columns: TemplateColumn[];
};
export type DetectResult =
  | { status: "detected"; mapping: DetectedMapping; notes: string[] }
  | {
      status: "needs_admin";
      reason: string;
      partial?: { rows: number; top: number; bottom: number };
    };

const keys = ["rank", "team", "kills", "points"] as const;
function validImage(img: RawImage): boolean {
  return (
    Number.isInteger(img.width) &&
    Number.isInteger(img.height) &&
    img.width >= 160 &&
    img.height >= 120 &&
    img.width * img.height <= 24_000_000 &&
    img.data.length === img.width * img.height * 4
  );
}

/** Conservative line-geometry detector. Ambiguous designs are sent for review. */
export function detectTable(img: RawImage): DetectResult {
  if (!validImage(img))
    return {
      status: "needs_admin",
      reason: "Image dimensions or RGBA buffer are invalid.",
    };
  const { width: w, height: h, data } = img;
  const luminance = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return (
      0.2126 * Number(data[i]) +
      0.7152 * Number(data[i + 1]) +
      0.0722 * Number(data[i + 2])
    );
  };
  const horizontal: number[] = [];
  for (let y = Math.floor(h * 0.12); y < h * 0.92; y++) {
    let edge = 0;
    for (
      let x = Math.floor(w * 0.05);
      x < w * 0.95;
      x += Math.max(1, Math.floor(w / 500))
    ) {
      if (Math.abs(luminance(x, y) - luminance(x, Math.min(h - 1, y + 1))) > 28)
        edge++;
    }
    if (edge > Math.floor((w / Math.max(3, Math.floor(w / 500))) * 0.42))
      horizontal.push(y);
  }
  const lines: number[] = [];
  for (const y of horizontal)
    if (!lines.length || y - lines[lines.length - 1] > Math.max(2, h * 0.004))
      lines.push(y);
  const steps = lines.slice(1).map((y, i) => y - lines[i]);
  if (steps.length < 12)
    return {
      status: "needs_admin",
      reason: "Fewer than 12 visible row intervals were found.",
    };
  const med = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)];
  let best: number[] = [];
  for (let i = 0; i < lines.length - 12; i++) {
    const chain = [lines[i]];
    for (let j = i + 1; j < lines.length; j++) {
      if (Math.abs(lines[j] - lines[j - 1] - med) <= med * 0.22)
        chain.push(lines[j]);
      else break;
    }
    if (chain.length > best.length) best = chain;
  }
  if (best.length < 13)
    return {
      status: "needs_admin",
      reason: "No stable 12-row boundary sequence was found.",
    };
  // Do not infer semantic columns from decorative vertical rules; manual review required.
  return {
    status: "needs_admin",
    reason:
      "Row geometry is plausible, but semantic column alignment requires Super Admin review.",
    partial: {
      rows: best.length - 1,
      top: best[0] / h,
      bottom: best[best.length - 1] / h,
    },
  };
}

export function validateMapping(
  mapping: DetectedMapping,
  width: number,
  height: number,
): string | null {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1
  )
    return "Invalid image dimensions.";
  if (
    !Number.isInteger(mapping.rows) ||
    mapping.rows < 12 ||
    mapping.rows > 100
  )
    return "Template must provide at least 12 rows.";
  if (
    !Number.isFinite(mapping.top) ||
    !Number.isFinite(mapping.bottom) ||
    mapping.top < 0 ||
    mapping.bottom > 1 ||
    mapping.top >= mapping.bottom
  )
    return "Invalid row boundary fractions.";
  if (
    mapping.columns.length !== 4 ||
    keys.some((key) => !mapping.columns.some((column) => column.key === key))
  )
    return "All four required columns must be mapped exactly once.";
  const cols = [...mapping.columns].sort((a, b) => a.x - b.x);
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (
      !Number.isFinite(c.x) ||
      !Number.isFinite(c.width) ||
      c.x < 0 ||
      c.width <= 0 ||
      c.x + c.width > 1
    )
      return "Column coordinates must fit inside the image.";
    if (i && cols[i - 1].x + cols[i - 1].width > c.x + 0.0001)
      return "Column mappings overlap.";
  }
  return null;
}
