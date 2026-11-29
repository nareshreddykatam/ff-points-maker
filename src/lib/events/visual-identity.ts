export const NAME_SHAPE_WIDTH = 32;
export const NAME_SHAPE_HEIGHT = 12;

/** Contrast-normalize a grayscale name crop into a centered binary template. */
export function normalizeNameShape(
  gray: ArrayLike<number>,
  width: number,
  height: number,
  threshold: number,
  bounds?: { left: number; top: number; right: number; bottom: number },
) {
  if (width < 1 || height < 1 || gray.length < width * height) return [];
  let left = bounds?.left ?? width,
    top = bounds?.top ?? height,
    right = bounds?.right ?? -1,
    bottom = bounds?.bottom ?? -1;
  if (!bounds) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (gray[y * width + x] < threshold) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  const boxWidth = right - left + 1,
    boxHeight = bottom - top + 1;
  if (boxWidth < 4 || boxHeight < 4) return [];
  const innerWidth = NAME_SHAPE_WIDTH - 2;
  const innerHeight = NAME_SHAPE_HEIGHT - 2;
  const scale = Math.min(innerWidth / boxWidth, innerHeight / boxHeight);
  const drawWidth = Math.max(1, Math.round(boxWidth * scale));
  const drawHeight = Math.max(1, Math.round(boxHeight * scale));
  const offsetX = Math.floor((NAME_SHAPE_WIDTH - drawWidth) / 2);
  const offsetY = Math.floor((NAME_SHAPE_HEIGHT - drawHeight) / 2);
  const signature = Array<number>(NAME_SHAPE_WIDTH * NAME_SHAPE_HEIGHT).fill(0);
  for (let y = 0; y < drawHeight; y++) {
    for (let x = 0; x < drawWidth; x++) {
      const sourceX = Math.min(
        right,
        left + Math.floor((x * boxWidth) / drawWidth),
      );
      const sourceY = Math.min(
        bottom,
        top + Math.floor((y * boxHeight) / drawHeight),
      );
      signature[(offsetY + y) * NAME_SHAPE_WIDTH + offsetX + x] =
        gray[sourceY * width + sourceX] >= threshold ? 1 : 0;
    }
  }
  return signature;
}

/** Shift-tolerant shape similarity; useful for review ranking, not identity proof. */
export function compareNameShapes(left: number[], right: number[]) {
  if (
    left.length !== NAME_SHAPE_WIDTH * NAME_SHAPE_HEIGHT ||
    right.length !== left.length
  )
    return 0;
  let best = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      let intersection = 0,
        union = 0;
      for (let y = 0; y < NAME_SHAPE_HEIGHT; y++) {
        const otherY = y + dy;
        for (let x = 0; x < NAME_SHAPE_WIDTH; x++) {
          const a = left[y * NAME_SHAPE_WIDTH + x] > 0;
          const otherX = x + dx;
          const b =
            otherX >= 0 &&
            otherX < NAME_SHAPE_WIDTH &&
            otherY >= 0 &&
            otherY < NAME_SHAPE_HEIGHT &&
            right[otherY * NAME_SHAPE_WIDTH + otherX] > 0;
          intersection += Number(a && b);
          union += Number(a || b);
        }
      }
      best = Math.max(best, union ? intersection / union : 0);
    }
  }
  return best;
}

/** Maximum-weight one-to-one assignment for a rectangular score matrix. */
export function maximumWeightAssignment(weights: number[][]) {
  const rows = weights.length;
  const columns = Math.max(rows, ...weights.map((row) => row.length), 0);
  if (!rows || !columns) return [];
  const cost = Array.from({ length: rows + 1 }, (_, i) =>
    Array.from({ length: columns + 1 }, (_, j) =>
      i === 0 || j === 0 ? 0 : -(weights[i - 1][j - 1] ?? 0),
    ),
  );
  const u = Array<number>(rows + 1).fill(0);
  const v = Array<number>(columns + 1).fill(0);
  const p = Array<number>(columns + 1).fill(0);
  const way = Array<number>(columns + 1).fill(0);
  for (let i = 1; i <= rows; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array<number>(columns + 1).fill(Number.POSITIVE_INFINITY);
    const used = Array<boolean>(columns + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Number.POSITIVE_INFINITY,
        j1 = 0;
      for (let j = 1; j <= columns; j++) {
        if (used[j]) continue;
        const current = cost[i0][j] - u[i0] - v[j];
        if (current < minv[j]) {
          minv[j] = current;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= columns; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const assignment = Array<number>(rows).fill(-1);
  for (let j = 1; j <= columns; j++)
    if (p[j]) assignment[p[j] - 1] = j - 1;
  return assignment;
}
