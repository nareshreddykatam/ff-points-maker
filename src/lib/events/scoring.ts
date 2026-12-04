import { integer } from "./input.ts";

export const standardPlacementPoints = [
  12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0,
] as const;
export const standardKillMultiplier = 1;

export function eventScoring(form: FormData) {
  const mode = form.get("scoring_mode");
  if (
    mode === "standard" ||
    (mode === null && !form.has("multiplier") && !form.has("p1"))
  )
    return {
      points: [...standardPlacementPoints],
      multiplier: standardKillMultiplier,
    };
  if (mode !== "custom" && mode !== null) return null;

  const points = standardPlacementPoints.map((_, index) =>
    integer(form.get("p" + (index + 1))),
  );
  const raw = form.get("multiplier");
  const multiplier = Number(raw);
  if (
    points.some((point) => point === null) ||
    typeof raw !== "string" ||
    !raw.trim() ||
    !Number.isFinite(multiplier) ||
    multiplier < 0
  )
    return null;
  return { points, multiplier };
}
