import { polylinePath } from './path';
import type { AnalyticPath, Calibration, CalibrationError, Pt, Result, TraceError } from './types';

/** Calibration points closer than this many image pixels give an unreliable scale and are refused. */
export const MIN_CALIBRATION_PX = 10;

/**
 * Scale from two stable image-px points and the known distance between them in mm.
 * Coordinates are unrounded floats in the image's own pixel grid (never screen px).
 */
export function calibrate(a: Pt, b: Pt, knownMm: number): Result<Calibration, CalibrationError> {
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) {
    return { ok: false, error: { code: 'invalid_input', message: 'Scale points must be finite numbers.' } };
  }
  if (!Number.isFinite(knownMm) || knownMm <= 0) {
    return { ok: false, error: { code: 'invalid_distance', message: 'The known distance must be a number above 0 mm.' } };
  }
  const px = Math.hypot(b.x - a.x, b.y - a.y);
  if (px === 0) {
    return { ok: false, error: { code: 'coincident_points', message: 'The two scale points are the same point. Mark two different points.' } };
  }
  if (px < MIN_CALIBRATION_PX) {
    return {
      ok: false,
      error: { code: 'points_too_close', message: `The scale points are only ${px.toFixed(1)} px apart. Mark points at least ${MIN_CALIBRATION_PX} px apart, ideally far apart.` },
    };
  }
  return { ok: true, value: { mmPerPx: knownMm / px, pxDistance: px, knownMm } };
}

/** Image px to mm. Uniform scale only; the origin stays at the image origin and y still points down. */
export function pxToMm(cal: Calibration, p: Pt): Pt {
  return { x: p.x * cal.mmPerPx, y: p.y * cal.mmPerPx };
}

/** Hand-traced image-px points to an analytic mm path of straight segments. */
export function traceToPath(pointsPx: Pt[], cal: Calibration): Result<AnalyticPath, TraceError> {
  for (let i = 0; i < pointsPx.length; i++) {
    const p = pointsPx[i]!;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return { ok: false, error: { code: 'non_finite', index: i, message: `Trace point ${i + 1} is not a valid position.` } };
    }
  }
  if (pointsPx.length < 2) {
    return { ok: false, error: { code: 'insufficient_points', index: pointsPx.length, message: 'Add at least 2 points to trace the stitching line (more for a curve).' } };
  }
  for (let i = 1; i < pointsPx.length; i++) {
    const a = pointsPx[i - 1]!, b = pointsPx[i]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) === 0) {
      return { ok: false, error: { code: 'zero_length_segment', index: i, message: `Trace points ${i} and ${i + 1} are at the same spot. Remove one or move it.` } };
    }
  }
  return { ok: true, value: polylinePath(pointsPx.map((p) => pxToMm(cal, p))) };
}
