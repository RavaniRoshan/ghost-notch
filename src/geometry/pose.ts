import { pathLength, pointAt, tangentAt } from './path';
import type { AnalyticPath, WalkPose } from './types';

/**
 * Rigid transform for the moving piece's point at distance d to sit on the reference's point at distance d,
 * with both tangents aligned. d is clamped to each path's own length (the shorter piece stops at its end).
 * Apply `matrix` to the moving piece's own coordinates (SVG matrix(a b c d e f)).
 */
export function walkPose(reference: AnalyticPath, moving: AnalyticPath, d: number): WalkPose {
  const dr = Math.min(Math.max(d, 0), pathLength(reference));
  const dm = Math.min(Math.max(d, 0), pathLength(moving));
  const pr = pointAt(reference, dr);
  const tr = tangentAt(reference, dr);
  const pm = pointAt(moving, dm);
  const tm = tangentAt(moving, dm);
  const theta = Math.atan2(tr.y, tr.x) - Math.atan2(tm.y, tm.x);
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const e = pr.x - (cos * pm.x - sin * pm.y);
  const f = pr.y - (sin * pm.x + cos * pm.y);
  return { theta, matrix: { a: cos, b: sin, c: -sin, d: cos, e, f }, point: pr, tangent: tr };
}
