/** Return a conservative valley between two adjacent glyphs, if one is clear. */
export function findTwoDigitSplit(
  columns: number[],
  glyphHeight: number,
): number | null {
  const width = columns.length;
  if (width < glyphHeight * 0.52 || width > glyphHeight * 1.8) return null;
  const low = Math.ceil(width * 0.24);
  const high = Math.floor(width * 0.76);
  let split: number | null = null;
  let bestRatio = 1;
  for (let cut = low; cut <= high; cut++) {
    const leftPeak = Math.max(...columns.slice(0, cut));
    const rightPeak = Math.max(...columns.slice(cut));
    const valley = Math.min(columns[cut - 1], columns[cut]);
    if (
      leftPeak < glyphHeight * 0.18 ||
      rightPeak < glyphHeight * 0.18 ||
      Math.min(cut, width - cut) < glyphHeight * 0.12
    )
      continue;
    const ratio = valley / Math.min(leftPeak, rightPeak);
    if (ratio < bestRatio) {
      bestRatio = ratio;
      split = cut;
    }
  }
  return bestRatio <= 0.3 ? split : null;
}
