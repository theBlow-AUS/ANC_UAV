const AVERAGE_GLYPH_WIDTH = 0.68;
const MIN_METRIC_FONT_SIZE = 18;

/** Fit an inline value and smaller unit into its measured card width. */
export function fittedInlineFontSize(
  value: string,
  unit: string | undefined,
  baseFontSize: number,
  availableWidth: number,
  unitFontSize: number,
) {
  if (!Number.isFinite(baseFontSize) || baseFontSize <= 0) {
    return MIN_METRIC_FONT_SIZE;
  }

  const scaledUnitSize = Number.isFinite(unitFontSize)
    ? Math.min(baseFontSize, Math.max(0, unitFontSize))
    : baseFontSize * 0.4;
  const relativeWidth =
    Math.max(1, value.length) * AVERAGE_GLYPH_WIDTH +
    (unit ? 0.35 + unit.length * AVERAGE_GLYPH_WIDTH * (scaledUnitSize / baseFontSize) : 0);
  const width =
    Number.isFinite(availableWidth) && availableWidth > 0
      ? availableWidth
      : baseFontSize * 2.7;

  return Math.max(
    MIN_METRIC_FONT_SIZE,
    Math.min(baseFontSize, Math.floor(width / relativeWidth)),
  );
}
