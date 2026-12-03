import type { AnalyticPath, BBox, CubicSeg, Matrix, Polyline, Pt, Seg } from './types';

// 5-point Gauss-Legendre nodes/weights on [-1, 1].
const GL_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const GL_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
const CUBIC_PANELS = 32;
/** Slack allowed when a distance is just outside [0, length] (floating-point noise), mm. */
export const DIST_EPS = 1e-9;

function cubicSpeed(s: CubicSeg, t: number): number {
  const u = 1 - t;
  const dx = 3 * (u * u * (s.p1.x - s.p0.x) + 2 * u * t * (s.p2.x - s.p1.x) + t * t * (s.p3.x - s.p2.x));
  const dy = 3 * (u * u * (s.p1.y - s.p0.y) + 2 * u * t * (s.p2.y - s.p1.y) + t * t * (s.p3.y - s.p2.y));
  return Math.hypot(dx, dy);
}

/** Arc length of a cubic from t=0 to t, composite 5-point Gauss-Legendre. */
function cubicLengthTo(s: CubicSeg, t: number): number {
  if (t <= 0) return 0;
  const h = t / CUBIC_PANELS;
  let sum = 0;
  for (let k = 0; k < CUBIC_PANELS; k++) {
    const mid = (k + 0.5) * h;
    for (let i = 0; i < 5; i++) sum += GL_W[i]! * cubicSpeed(s, mid + GL_X[i]! * 0.5 * h);
  }
  return sum * 0.5 * h;
}

function cubicPoint(s: CubicSeg, t: number): Pt {
  const u = 1 - t;
  const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
  return {
    x: b0 * s.p0.x + b1 * s.p1.x + b2 * s.p2.x + b3 * s.p3.x,
    y: b0 * s.p0.y + b1 * s.p1.y + b2 * s.p2.y + b3 * s.p3.y,
  };
}

function cubicTangent(s: CubicSeg, t: number): Pt {
  const u = 1 - t;
  const dx = u * u * (s.p1.x - s.p0.x) + 2 * u * t * (s.p2.x - s.p1.x) + t * t * (s.p3.x - s.p2.x);
  const dy = u * u * (s.p1.y - s.p0.y) + 2 * u * t * (s.p2.y - s.p1.y) + t * t * (s.p3.y - s.p2.y);
  return unit({ x: dx, y: dy });
}

function unit(v: Pt): Pt {
  const n = Math.hypot(v.x, v.y);
  return n === 0 ? { x: 1, y: 0 } : { x: v.x / n, y: v.y / n };
}

/** Exact (lines, arcs) or Gauss-Legendre (cubics) length of one segment, mm. */
export function segLength(seg: Seg): number {
  switch (seg.kind) {
    case 'line':
      return Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y);
    case 'arc':
      return Math.abs(seg.r * seg.sweep);
    case 'cubic':
      return cubicLengthTo(seg, 1);
  }
}

/** Curve parameter t of a cubic at arc length s from its start (bisection on the same quadrature). */
function cubicParamAt(seg: CubicSeg, s: number, total: number): number {
  if (s <= 0) return 0;
  if (s >= total) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (cubicLengthTo(seg, mid) < s) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function segPointAt(seg: Seg, s: number, total: number): Pt {
  switch (seg.kind) {
    case 'line': {
      const f = total === 0 ? 0 : s / total;
      return { x: seg.a.x + (seg.b.x - seg.a.x) * f, y: seg.a.y + (seg.b.y - seg.a.y) * f };
    }
    case 'arc': {
      const ang = seg.a0 + (total === 0 ? 0 : (s / total) * seg.sweep);
      return { x: seg.c.x + seg.r * Math.cos(ang), y: seg.c.y + seg.r * Math.sin(ang) };
    }
    case 'cubic':
      return cubicPoint(seg, cubicParamAt(seg, s, total));
  }
}

function segTangentAt(seg: Seg, s: number, total: number): Pt {
  switch (seg.kind) {
    case 'line':
      return unit({ x: seg.b.x - seg.a.x, y: seg.b.y - seg.a.y });
    case 'arc': {
      const ang = seg.a0 + (total === 0 ? 0 : (s / total) * seg.sweep);
      const sg = seg.sweep < 0 ? -1 : 1;
      return { x: -sg * Math.sin(ang), y: sg * Math.cos(ang) };
    }
    case 'cubic':
      return cubicTangent(seg, cubicParamAt(seg, s, total));
  }
}

interface Model {
  lens: number[];
  /** cum[i] = distance at the start of segment i; cum[n] = total. */
  cum: number[];
  length: number;
}

const models = new WeakMap<AnalyticPath, Model>();

function model(path: AnalyticPath): Model {
  let m = models.get(path);
  if (!m) {
    const lens = path.segs.map(segLength);
    const cum = [0];
    for (const l of lens) cum.push(cum[cum.length - 1]! + l);
    m = { lens, cum, length: cum[cum.length - 1]! };
    models.set(path, m);
  }
  return m;
}

/** Total arc length, mm. */
export function pathLength(path: AnalyticPath): number {
  return model(path).length;
}

/** Cumulative lengths: element i is the distance at the start of segment i; the last is the total. */
export function cumulativeLengths(path: AnalyticPath): number[] {
  return model(path).cum.slice();
}

function locate(path: AnalyticPath, d: number): { seg: Seg; s: number; len: number } {
  const m = model(path);
  if (path.segs.length === 0) throw new RangeError('empty path');
  if (!Number.isFinite(d) || d < -DIST_EPS || d > m.length + DIST_EPS) {
    throw new RangeError(`distance ${d} outside [0, ${m.length}]`);
  }
  const dd = Math.min(Math.max(d, 0), m.length);
  // Largest i with cum[i] <= dd, at most n-1 (the last segment owns the end point).
  let lo = 0, hi = path.segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (m.cum[mid]! <= dd) lo = mid;
    else hi = mid - 1;
  }
  return { seg: path.segs[lo]!, s: dd - m.cum[lo]!, len: m.lens[lo]! };
}

/** Point at arc distance d (mm) from the path start. Throws RangeError outside [0, length] (1e-9 slack). */
export function pointAt(path: AnalyticPath, d: number): Pt {
  const { seg, s, len } = locate(path, d);
  return segPointAt(seg, s, len);
}

/** Unit tangent at arc distance d. At a join it is the tangent of the later segment. */
export function tangentAt(path: AnalyticPath, d: number): Pt {
  const { seg, s, len } = locate(path, d);
  return segTangentAt(seg, s, len);
}

function reverseSeg(seg: Seg): Seg {
  switch (seg.kind) {
    case 'line':
      return { kind: 'line', a: seg.b, b: seg.a };
    case 'arc':
      return { kind: 'arc', c: seg.c, r: seg.r, a0: seg.a0 + seg.sweep, sweep: -seg.sweep };
    case 'cubic':
      return { kind: 'cubic', p0: seg.p3, p1: seg.p2, p2: seg.p1, p3: seg.p0 };
  }
}

/** The same curve traversed end to start. */
export function reversePath(path: AnalyticPath): AnalyticPath {
  return { segs: path.segs.map(reverseSeg).reverse() };
}

/** Apply a similarity transform (rotation + uniform scale + translation). Throws for shear or reflection. */
export function transformPath(path: AnalyticPath, m: Matrix): AnalyticPath {
  const scale = Math.hypot(m.a, m.b);
  const tol = 1e-9 * Math.max(1, scale);
  if (Math.abs(m.a - m.d) > tol || Math.abs(m.b + m.c) > tol || scale === 0) {
    throw new Error('transformPath: matrix must be a similarity (rotation, uniform scale, translation)');
  }
  const theta = Math.atan2(m.b, m.a);
  const tp = (p: Pt): Pt => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
  return {
    segs: path.segs.map((s): Seg => {
      switch (s.kind) {
        case 'line':
          return { kind: 'line', a: tp(s.a), b: tp(s.b) };
        case 'arc':
          return { kind: 'arc', c: tp(s.c), r: s.r * scale, a0: s.a0 + theta, sweep: s.sweep };
        case 'cubic':
          return { kind: 'cubic', p0: tp(s.p0), p1: tp(s.p1), p2: tp(s.p2), p3: tp(s.p3) };
      }
    }),
  };
}

/** Matrix for rotation by `theta` about the origin, uniform `scale`, then translation (tx, ty). */
export function similarity(theta: number, scale: number, tx: number, ty: number): Matrix {
  const a = scale * Math.cos(theta), b = scale * Math.sin(theta);
  return { a, b, c: -b, d: a, e: tx, f: ty };
}

/** Line-segment path through points (used for hand-traced pieces already in mm). */
export function polylinePath(pts: Pt[]): AnalyticPath {
  const segs: Seg[] = [];
  for (let i = 1; i < pts.length; i++) segs.push({ kind: 'line', a: pts[i - 1]!, b: pts[i]! });
  return { segs };
}

/** Default chordal tolerance for flattening, mm. A vertex-to-chord sag never exceeds it. */
export const FLATTEN_TOLERANCE_MM = 0.005;

/**
 * Flatten to a polyline whose chords stay within `tolerance` mm of the curve (chordal tolerance).
 * Vertices carry exact analytic distances in `s`. Lines stay as they are.
 */
export function flatten(path: AnalyticPath, tolerance: number = FLATTEN_TOLERANCE_MM): Polyline {
  if (!(tolerance > 0)) throw new RangeError('tolerance must be > 0');
  const m = model(path);
  const pts: Pt[] = [];
  const s: number[] = [];
  const push = (p: Pt, dist: number) => {
    pts.push(p);
    s.push(dist);
  };
  path.segs.forEach((seg, i) => {
    const base = m.cum[i]!;
    const len = m.lens[i]!;
    if (i === 0) push(pointAt0(seg), base);
    let n = 1;
    if (seg.kind === 'arc') {
      const step = tolerance >= seg.r ? Math.PI : 2 * Math.acos(1 - tolerance / seg.r);
      n = Math.max(1, Math.ceil(Math.abs(seg.sweep) / step));
    } else if (seg.kind === 'cubic') {
      // Sag of a chord over parameter step h is <= h^2 * max|B''| / 8, and |B''| <= 6 * max second difference.
      const d1 = Math.hypot(seg.p0.x - 2 * seg.p1.x + seg.p2.x, seg.p0.y - 2 * seg.p1.y + seg.p2.y);
      const d2 = Math.hypot(seg.p1.x - 2 * seg.p2.x + seg.p3.x, seg.p1.y - 2 * seg.p2.y + seg.p3.y);
      n = Math.max(1, Math.ceil(Math.sqrt((6 * Math.max(d1, d2)) / (8 * tolerance))));
    }
    for (let k = 1; k <= n; k++) {
      if (seg.kind === 'cubic') {
        const t = k / n;
        push(cubicPoint(seg, t), k === n ? base + len : base + cubicLengthTo(seg, t));
      } else {
        const dist = k === n ? len : (len * k) / n;
        push(segPointAt(seg, dist, len), base + dist);
      }
    }
  });
  return { pts, s, tolerance };
}

function pointAt0(seg: Seg): Pt {
  return segPointAt(seg, 0, segLength(seg));
}

export interface FlattenCheck {
  /** |polyline length - analytic length|, mm. */
  lengthError: number;
  /** Largest distance from a chord midpoint to the analytic curve at the same distance, mm. */
  maxSag: number;
}

/** Check a flattening against the analytic path (the stated bound is `poly.tolerance` for maxSag). */
export function checkFlatten(path: AnalyticPath, poly: Polyline): FlattenCheck {
  let polyLen = 0;
  let maxSag = 0;
  for (let i = 1; i < poly.pts.length; i++) {
    const a = poly.pts[i - 1]!, b = poly.pts[i]!;
    polyLen += Math.hypot(b.x - a.x, b.y - a.y);
    const mid = pointAt(path, (poly.s[i - 1]! + poly.s[i]!) / 2);
    maxSag = Math.max(maxSag, distToSegment(mid, a, b));
  }
  return { lengthError: Math.abs(polyLen - pathLength(path)), maxSag };
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Bounding box from a 0.001 mm flattening (error <= 0.001 mm). */
export function pathBounds(path: AnalyticPath): BBox {
  const poly = flatten(path, 0.001);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of poly.pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** SVG path data (`d` attribute) for the path, using true arcs and cubics. Numbers keep full precision. */
export function toSvgPathData(path: AnalyticPath): string {
  const out: string[] = [];
  path.segs.forEach((seg, i) => {
    switch (seg.kind) {
      case 'line':
        if (i === 0) out.push(`M${seg.a.x} ${seg.a.y}`);
        out.push(`L${seg.b.x} ${seg.b.y}`);
        break;
      case 'arc': {
        const sa = seg.a0, ea = seg.a0 + seg.sweep;
        const start = { x: seg.c.x + seg.r * Math.cos(sa), y: seg.c.y + seg.r * Math.sin(sa) };
        const end = { x: seg.c.x + seg.r * Math.cos(ea), y: seg.c.y + seg.r * Math.sin(ea) };
        if (i === 0) out.push(`M${start.x} ${start.y}`);
        // Split arcs of 180 degrees or more so the SVG large-arc flag is unambiguous.
        const parts = Math.max(1, Math.ceil(Math.abs(seg.sweep) / (Math.PI * 0.999)));
        for (let k = 1; k <= parts; k++) {
          const ang = sa + (seg.sweep * k) / parts;
          const q = k === parts ? end : { x: seg.c.x + seg.r * Math.cos(ang), y: seg.c.y + seg.r * Math.sin(ang) };
          out.push(`A${seg.r} ${seg.r} 0 0 ${seg.sweep >= 0 ? 1 : 0} ${q.x} ${q.y}`);
        }
        break;
      }
      case 'cubic':
        if (i === 0) out.push(`M${seg.p0.x} ${seg.p0.y}`);
        out.push(`C${seg.p1.x} ${seg.p1.y} ${seg.p2.x} ${seg.p2.y} ${seg.p3.x} ${seg.p3.y}`);
        break;
    }
  });
  return out.join(' ');
}
