import { flatten, pathLength, pointAt } from './path';
import type { AnalyticPath, Polyline, ProjectionResult, Pt } from './types';

const polyCache = new WeakMap<AnalyticPath, Polyline>();
/** Flattening tolerance used to find the nearest chord before refining on the analytic curve, mm. */
const PROJECT_FLATTEN_MM = 0.01;
/** Two candidates closer than this (mm) are a tie; the lowest distance along the path wins. */
export const PROJECT_TIE_EPS = 1e-9;

export interface ProjectOptions {
  /** Reject points farther than this from the path, mm. Required: there is no unlimited default. */
  maxDistance: number;
}

/**
 * Nearest point on the path to `p`.
 * Rule: smallest Euclidean distance; ties (within PROJECT_TIE_EPS) go to the lowest distance along the path.
 * Result `s` is exact analytic arc length (refined on the true curve, not the flattened chord).
 * Points farther than maxDistance are rejected with reason 'too_far'. Result s is within [0, length].
 */
export function project(path: AnalyticPath, p: Pt, opts: ProjectOptions): ProjectionResult {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !(opts.maxDistance >= 0) || path.segs.length === 0) {
    return { ok: false, reason: 'invalid', distance: NaN };
  }
  let poly = polyCache.get(path);
  if (!poly) {
    poly = flatten(path, PROJECT_FLATTEN_MM);
    polyCache.set(path, poly);
  }
  let bestI = 0;
  let bestD = Infinity;
  for (let i = 1; i < poly.pts.length; i++) {
    const a = poly.pts[i - 1]!, b = poly.pts[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    if (d < bestD - PROJECT_TIE_EPS) {
      bestD = d;
      bestI = i;
    }
  }
  // Refine on the analytic curve inside the winning chord (and its neighbours, in case of a kink).
  let lo = poly.s[Math.max(0, bestI - 2)]!;
  let hi = poly.s[Math.min(poly.s.length - 1, bestI + 1)]!;
  const dist = (s: number) => {
    const q = pointAt(path, s);
    return Math.hypot(q.x - p.x, q.y - p.y);
  };
  const gr = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - gr * (hi - lo), x2 = lo + gr * (hi - lo);
  let f1 = dist(x1), f2 = dist(x2);
  for (let i = 0; i < 60; i++) {
    if (f1 < f2) {
      hi = x2; x2 = x1; f2 = f1; x1 = hi - gr * (hi - lo); f1 = dist(x1);
    } else {
      lo = x1; x1 = x2; f1 = f2; x2 = lo + gr * (hi - lo); f2 = dist(x2);
    }
  }
  let s = (lo + hi) / 2;
  // Snap to the ends when the refinement lands on them within float noise.
  const L = pathLength(path);
  if (s < 1e-7) s = 0;
  if (s > L - 1e-7) s = L;
  const point = pointAt(path, s);
  const distance = Math.hypot(point.x - p.x, point.y - p.y);
  if (distance > opts.maxDistance) return { ok: false, reason: 'too_far', distance };
  return { ok: true, s, point, distance };
}
