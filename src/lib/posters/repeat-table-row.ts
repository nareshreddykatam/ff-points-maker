import type { PosterMappingV2 } from "./mapping-v2.ts";

export function repeatFirstTableRow(
  mapping: PosterMappingV2,
  step: number,
): PosterMappingV2 {
  if (mapping.layout !== "table" && mapping.layout !== "slot_list")
    throw new Error(
      "Repeat rows is available for regular tables and slot lists.",
    );
  const capacity = mapping.capacity ?? 12;
  if (
    !Number.isInteger(capacity) ||
    capacity < 2 ||
    capacity > 100 ||
    !Number.isFinite(step) ||
    step <= 0
  )
    throw new Error(
      "Enter a positive row spacing and a capacity from 2 to 100.",
    );
  const first = mapping.text.filter(
    (field) => field.source === "row" && field.rowIndex === 0,
  );
  if (!first.length) throw new Error("Map the first row before repeating it.");
  const occupied = new Set(
    mapping.text.map((field) => field.rowIndex + ":" + field.field),
  );
  const additions = Array.from(
    { length: capacity - 1 },
    (_, i) => i + 1,
  ).flatMap((rowIndex) =>
    first
      .filter((field) => !occupied.has(rowIndex + ":" + field.field))
      .map((field) => ({ ...field, rowIndex, y: field.y + step * rowIndex })),
  );
  if (additions.some((field) => field.y + field.height > 1.000001))
    throw new Error("The repeated rows would extend beyond the artwork.");
  return { ...mapping, text: [...mapping.text, ...additions] };
}
