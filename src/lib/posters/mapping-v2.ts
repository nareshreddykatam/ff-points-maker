import type { PosterData, PosterRow } from "@/components/poster-canvas";
export class MappedPosterRenderError extends Error {
  public code: string;
  public details?: Record<string, unknown>;
  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.code = code;
    this.details = details;
    this.name = "MappedPosterRenderError";
  }
}

export const posterFields = [
  "rank",
  "slot_number",
  "match_number",
  "team_name",
  "matches_played",
  "booyahs",
  "placement_points",
  "raw_kills",
  "kill_points",
  "total_points",
  "player_name",
  "player_kills",
  "match_points",
  "qualification_status",
  "event_name",
  "round_name",
  "group_name",
  "organisation_name",
  "event_date",
  "achievement_title",
] as const;

export type PosterFieldV2 = (typeof posterFields)[number];
export type PosterTextPlacement = {
  field: PosterFieldV2;
  x: number;
  y: number;
  width: number;
  height: number;
  source: "row" | "event";
  rowIndex?: number;
  required?: boolean;
  fontSize: number;
  minFontSize?: number;
  color: string;
  fontFamily?: string;
  fontWeight?: number;
  align?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
};
export type PosterImagePlacement = {
  source: "event" | "organisation" | "team";
  x: number;
  y: number;
  width: number;
  height: number;
  rowIndex?: number;
};
export type PosterMappingV2 = {
  schemaVersion: 2;
  layout: "table" | "podium_table" | "slot_list" | "certificate";
  capacity?: number;
  text: PosterTextPlacement[];
  images?: PosterImagePlacement[];
};

const rowFields = new Set<PosterFieldV2>([
  "rank",
  "slot_number",
  "team_name",
  "matches_played",
  "booyahs",
  "placement_points",
  "raw_kills",
  "kill_points",
  "total_points",
  "player_name",
  "player_kills",
  "match_points",
  "qualification_status",
]);
const eventFields = new Set<PosterFieldV2>([
  "event_name",
  "round_name",
  "group_name",
  "organisation_name",
  "event_date",
  "achievement_title",
  "match_number",
]);

function inside(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** Validates versioned, image-relative mappings without inferring field meaning. */
export function validatePosterMappingV2(value: unknown): string | null {
  if (!value || typeof value !== "object") return "Mapping must be an object.";
  const map = value as Partial<PosterMappingV2>;
  if (
    map.schemaVersion !== 2 ||
    !["table", "podium_table", "slot_list", "certificate"].includes(
      String(map.layout),
    )
  )
    return "Unsupported mapping schema or layout.";
  if (
    !Array.isArray(map.text) ||
    map.text.length < 1 ||
    map.text.length > 200 ||
    map.text.some((field) => !field || typeof field !== "object")
  )
    return "Mapping must contain 1 to 200 text fields.";
  if (
    map.capacity !== undefined &&
    (!Number.isInteger(map.capacity) || map.capacity < 1 || map.capacity > 100)
  )
    return "Capacity must be from 1 to 100.";
  if (
    map.images !== undefined &&
    (!Array.isArray(map.images) ||
      map.images.length > 100 ||
      map.images.some((image) => !image || typeof image !== "object"))
  )
    return "Invalid image regions.";
  const placements = [...map.text, ...(map.images ?? [])] as Array<
    Record<string, unknown>
  >;
  for (const item of placements) {
    if (
      ![item.x, item.y, item.width, item.height].every(inside) ||
      Number(item.width) <= 0 ||
      Number(item.height) <= 0 ||
      Number(item.x) + Number(item.width) > 1.000001 ||
      Number(item.y) + Number(item.height) > 1.000001
    )
      return "Every field must fit inside the image using fractional coordinates.";
  }
  for (const field of map.text) {
    if (
      !posterFields.includes(field.field) ||
      !["row", "event"].includes(field.source)
    )
      return "Unknown field or source.";
    if (
      field.source === "row" &&
      (!rowFields.has(field.field) ||
        !Number.isInteger(field.rowIndex) ||
        (field.rowIndex ?? -1) < 0 ||
        (map.capacity !== undefined && (field.rowIndex ?? 0) >= map.capacity))
    )
      return "Row field requires a valid, in-capacity row index.";
    if (field.source === "event" && !eventFields.has(field.field))
      return "Event field must use event metadata.";
    if (
      !Number.isFinite(field.fontSize) ||
      field.fontSize < 6 ||
      field.fontSize > 300 ||
      (field.minFontSize !== undefined &&
        (!Number.isFinite(field.minFontSize) ||
          field.minFontSize < 6 ||
          field.minFontSize > field.fontSize))
    )
      return "Font size is outside the supported range.";
    if (
      !/^#[0-9a-f]{6}$/i.test(field.color) ||
      !["left", "center", "right", undefined].includes(field.align)
    )
      return "Invalid text styling.";
    if (
      field.fontFamily &&
      ![
        "system-ui",
        "Arial",
        "Inter",
        "Georgia",
        "Roboto",
        "sans-serif",
      ].includes(field.fontFamily)
    )
      return "Unsupported font family.";
  }
  if (
    map.images?.some(
      (image) =>
        !["event", "organisation", "team"].includes(image.source) ||
        (image.source === "team" &&
          (!Number.isInteger(image.rowIndex) || (image.rowIndex ?? -1) < 0)),
    )
  )
    return "Invalid image source or row index.";
  for (let i = 0; i < placements.length; i++)
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i],
        b = placements[j];
      if (a.rowIndex === b.rowIndex && overlaps(a as never, b as never))
        return "Mapped fields overlap.";
    }
  return null;
}

type RowV2 = PosterRow & Record<string, unknown>;
type PosterDataV2 = PosterData & {
  organisation_name?: string;
  achievement_title?: string;
  rows: RowV2[];
};

export function isPosterMappingV2(value: unknown): value is PosterMappingV2 {
  return validatePosterMappingV2(value) === null;
}

/** Safe text accessor: absent evidence stays absent; numeric zero remains zero. */
export function posterFieldValue(
  field: PosterFieldV2,
  data: PosterDataV2,
  row?: RowV2,
): string | number | undefined {
  if (row && field === "rank" && row.rank === null) return "—";
  if (row && row[field] !== undefined && row[field] !== null) {
    const value = row[field];
    return typeof value === "string" && value.trim()
      ? value
      : typeof value === "number" && Number.isFinite(value)
        ? value
        : undefined;
  }
  const eventValues: Partial<Record<PosterFieldV2, unknown>> = {
    event_name: data.event_name,
    event_date: data.date,
    round_name: data.round,
    group_name: data.group,
    organisation_name: data.organisation_name,
    achievement_title: data.achievement_title,
    match_number: data.match,
  };
  const value = eventValues[field];
  return typeof value === "string" && value.trim()
    ? value
    : typeof value === "number" && Number.isFinite(value)
      ? value
      : undefined;
}

/** Renders one explicitly mapped poster. No fields are inferred or silently truncated. */
export async function renderPosterV2(
  src: string | Blob,
  mapping: PosterMappingV2,
  data: PosterDataV2,
): Promise<Blob> {
  const invalid = validatePosterMappingV2(mapping);
  if (invalid) throw new MappedPosterRenderError("INVALID_MAPPING", invalid);
  if (mapping.capacity !== undefined && data.rows.length > mapping.capacity)
    throw new MappedPosterRenderError(
      "INSUFFICIENT_ROWS",
      `Template capacity is ${mapping.capacity}; ${data.rows.length} rows were requested.`,
    );
  let bitmap: ImageBitmap | undefined;
  let image: HTMLImageElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    if (src instanceof Blob) bitmap = await createImageBitmap(src);
    else {
      image = new Image();
      image.crossOrigin = "anonymous";
      image.src = src;
      try {
        await image.decode();
      } catch {
        throw new MappedPosterRenderError(
          "IMAGE_LOAD_FAILED",
          "The template image could not be decoded.",
        );
      }
    }
    const width = bitmap?.width ?? image?.naturalWidth ?? 0;
    const height = bitmap?.height ?? image?.naturalHeight ?? 0;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 160 ||
      height < 120 ||
      width * height > 40_000_000
    )
      throw new MappedPosterRenderError(
        "IMAGE_LOAD_FAILED",
        "Template dimensions are invalid or too large.",
      );
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context)
      throw new MappedPosterRenderError(
        "CANVAS_UNAVAILABLE",
        "Canvas is unavailable.",
      );
    if (bitmap) context.drawImage(bitmap, 0, 0);
    else if (image) context.drawImage(image, 0, 0);
    const loadedImages = new Map<string, HTMLImageElement>();
    for (const item of mapping.images ?? []) {
      const row =
        item.rowIndex === undefined ? undefined : data.rows[item.rowIndex];
      const key = item.source === "team" ? row?.team_id : item.source;
      const url = key ? data.logos[key] : undefined;
      if (!url) continue;
      let logo = loadedImages.get(url);
      if (!logo) {
        logo = new Image();
        logo.crossOrigin = "anonymous";
        logo.src = url;
        try {
          await logo.decode();
        } catch {
          throw new MappedPosterRenderError(
            "IMAGE_LOAD_FAILED",
            "A mapped logo could not be decoded.",
          );
        }
        loadedImages.set(url, logo);
      }
      const scale = Math.min(
        (item.width * width) / logo.naturalWidth,
        (item.height * height) / logo.naturalHeight,
      );
      const w = logo.naturalWidth * scale,
        h = logo.naturalHeight * scale;
      context.drawImage(
        logo,
        item.x * width + (item.width * width - w) / 2,
        item.y * height + (item.height * height - h) / 2,
        w,
        h,
      );
    }
    for (const field of mapping.text) {
      const row =
        field.source === "row" ? data.rows[field.rowIndex!] : undefined;
      if (field.source === "row" && !row && mapping.capacity !== undefined)
        continue;
      if (field.source === "row" && !row)
        throw new MappedPosterRenderError(
          "INSUFFICIENT_ROWS",
          `Mapped source row ${field.rowIndex! + 1} is unavailable.`,
        );
      const value = posterFieldValue(field.field, data, row);
      if (value === undefined) {
        if (field.required !== false)
          throw new MappedPosterRenderError(
            "TEXT_OVERFLOW",
            `Required field ${field.field} is missing.`,
            { field: field.field, row: field.rowIndex },
          );
        continue;
      }
      const text = String(value);
      const x = field.x * width,
        y = field.y * height,
        boxWidth = field.width * width,
        boxHeight = field.height * height;
      const family = field.fontFamily ?? "system-ui",
        weight = field.fontWeight ?? 700;
      let size = field.fontSize;
      context.textBaseline =
        field.verticalAlign === "top"
          ? "top"
          : field.verticalAlign === "bottom"
            ? "bottom"
            : "middle";
      context.textAlign = field.align ?? "left";
      const baseline =
        field.verticalAlign === "top"
          ? y
          : field.verticalAlign === "bottom"
            ? y + boxHeight
            : y + boxHeight / 2;
      const tx =
        field.align === "center"
          ? x + boxWidth / 2
          : field.align === "right"
            ? x + boxWidth
            : x;
      while (size >= (field.minFontSize ?? 10)) {
        context.font = `${weight} ${size}px "${family}"`;
        const metrics = context.measureText(text);
        const textHeight =
          (metrics.actualBoundingBoxAscent ?? size * 0.8) +
          (metrics.actualBoundingBoxDescent ?? size * 0.2);
        if (metrics.width <= boxWidth && textHeight <= boxHeight) break;
        size--;
      }
      if (size < (field.minFontSize ?? 10))
        throw new MappedPosterRenderError(
          "TEXT_OVERFLOW",
          `Field ${field.field} does not fit at the minimum readable size.`,
          { field: field.field, row: field.rowIndex, value: text },
        );
      context.font = `${weight} ${size}px "${family}"`;
      context.fillStyle = field.color;
      context.fillText(text, tx, baseline);
    }
    return await new Promise<Blob>((resolve, reject) =>
      canvas!.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(
                new MappedPosterRenderError(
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
