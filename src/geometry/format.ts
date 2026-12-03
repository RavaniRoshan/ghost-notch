/** Presentation-only rounding. Measurement code never calls these. Uses U+2212 for negatives. */

const MINUS = '\u2212';

/** "12.0" or "\u221212.0". Negative zero and values that round to zero print as "0.0". */
export function formatNumber(v: number, digits = 1): string {
  const s = Math.abs(v).toFixed(digits);
  const isZero = Number(s) === 0;
  return v < 0 && !isZero ? MINUS + s : s;
}

/** "12.0 mm" */
export function formatMm(v: number, digits = 1): string {
  return `${formatNumber(v, digits)} mm`;
}

/** "+12.0 mm", "\u221212.0 mm", "0.0 mm" */
export function formatSignedMm(v: number, digits = 1): string {
  const s = formatNumber(v, digits);
  return v > 0 && Number(s) !== 0 ? `+${s} mm` : `${s} mm`;
}
