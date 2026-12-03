import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import expected from '../fixtures/expected.json';
import { pieces } from '../fixtures';
import {
  calibrate,
  checkFlatten,
  flatten,
  formatMm,
  formatSignedMm,
  pathBounds,
  pathLength,
  pointAt,
  polylinePath,
  project,
  pxToMm,
  reversePath,
  similarity,
  tangentAt,
  toSvgPathData,
  transformPath,
  traceToPath,
  walkPose,
} from './index';
import type { AnalyticPath, CubicSeg, Pt } from './types';

/** Recorded in evidence/decisions.md. Change both together. */
export const SEED = 20261203;
export const NUM_RUNS = 200;
const prop = { seed: SEED, numRuns: NUM_RUNS };

const close = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe('absolute oracles (hand sums and closed forms)', () => {
  it('3-4-5 line is 5 mm and its midpoint is (1.5, 2)', () => {
    const p: AnalyticPath = { segs: [{ kind: 'line', a: { x: 0, y: 0 }, b: { x: 3, y: 4 } }] };
    expect(pathLength(p)).toBe(5);
    expect(pointAt(p, 2.5)).toEqual({ x: 1.5, y: 2 });
    close(tangentAt(p, 1).x, 0.6, 1e-15);
    close(tangentAt(p, 1).y, 0.8, 1e-15);
  });

  it('a 100 mm square traced as lines is 400 mm', () => {
    const sq = polylinePath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 0 }]);
    expect(pathLength(sq)).toBe(400);
    expect(pointAt(sq, 250)).toEqual({ x: 50, y: 100 });
  });

  it('a quarter circle of radius 50 is 50*pi/2 and its midpoint sits at 45 degrees', () => {
    const p: AnalyticPath = { segs: [{ kind: 'arc', c: { x: 0, y: 0 }, r: 50, a0: 0, sweep: Math.PI / 2 }] };
    close(pathLength(p), (50 * Math.PI) / 2, 1e-12);
    const m = pointAt(p, (50 * Math.PI) / 4);
    close(m.x, 50 * Math.SQRT1_2, 1e-12);
    close(m.y, 50 * Math.SQRT1_2, 1e-12);
    const t = tangentAt(p, (50 * Math.PI) / 4);
    close(t.x, -Math.SQRT1_2, 1e-12);
    close(t.y, Math.SQRT1_2, 1e-12);
  });

  it('a cubic whose control points lie on a line has the line length (100 mm)', () => {
    const c: CubicSeg = { kind: 'cubic', p0: { x: 0, y: 0 }, p1: { x: 20, y: 0 }, p2: { x: 70, y: 0 }, p3: { x: 100, y: 0 } };
    close(pathLength({ segs: [c] }), 100, 1e-9);
    // distance 40 is x = 40 on the line, whatever the parametrisation
    close(pointAt({ segs: [c] }, 40).x, 40, 1e-8);
  });

  it('fixture totals are 180 mm and the hand sums 72 + 108 and 84 + 96 are 180', () => {
    expect(72 + 108).toBe(180);
    expect(84 + 96).toBe(180);
    close(pathLength(pieces.neckline.path), 180, 1e-9);
    close(pathLength(pieces.collar.path), 180, 1e-9);
  });
});

describe('independent Python oracle (src/fixtures/expected.json)', () => {
  for (const [id, exp] of Object.entries(expected.fixtures)) {
    it(`${id}: length, segment lengths, points and tangents agree`, () => {
      const piece = pieces[id as keyof typeof pieces];
      close(pathLength(piece.path), exp.length, 1e-9);
      exp.segmentLengths.forEach((l, i) => close(pathLength({ segs: [piece.path.segs[i]!] }), l, 1e-9));
      for (const s of exp.samples) {
        const p = pointAt(piece.path, s.d);
        const t = tangentAt(piece.path, Math.min(s.d, exp.length - 1e-6));
        close(p.x, s.x, 1e-6);
        close(p.y, s.y, 1e-6);
        // tangents at exact joins belong to the later segment; compare away from joins only
        if (![0, 30, 90, 100].includes(s.d) && s.d < exp.length) {
          close(t.x, s.tx, 1e-6);
          close(t.y, s.ty, 1e-6);
        }
      }
      exp.notchPoints.forEach((n, i) => {
        close(piece.notches[i]!, n.d, 0);
        close(piece.notchPoints[i]!.x, n.x, 1e-6);
        close(piece.notchPoints[i]!.y, n.y, 1e-6);
      });
    });
  }

  for (const c of expected.cubics) {
    it(`cubic ${c.name}: Gauss-Legendre length and half-length point agree with Simpson`, () => {
      const path: AnalyticPath = { segs: [c.seg as CubicSeg] };
      close(pathLength(path), c.length, 1e-8);
      const m = pointAt(path, c.half.d);
      close(m.x, c.half.x, 1e-6);
      close(m.y, c.half.y, 1e-6);
      const t = tangentAt(path, c.half.d);
      close(t.x, c.half.tx, 1e-6);
      close(t.y, c.half.ty, 1e-6);
    });
  }
});

describe('flattening with a stated chordal tolerance', () => {
  const cubic: AnalyticPath = { segs: [expected.cubics[2]!.seg as CubicSeg] };
  for (const [name, path] of [['neckline', pieces.neckline.path], ['collar', pieces.collar.path], ['cut edge', pieces.collar.cutEdge], ['cubic', cubic]] as const) {
    it(`${name}: sag <= 0.005 mm and length error <= 0.01 mm`, () => {
      const poly = flatten(path, 0.005);
      const chk = checkFlatten(path, poly);
      expect(chk.maxSag).toBeLessThanOrEqual(0.005 + 1e-9);
      expect(chk.lengthError).toBeLessThanOrEqual(0.01);
      expect(poly.s[poly.s.length - 1]).toBeCloseTo(pathLength(path), 9);
    });
  }
  it('rejects a non-positive tolerance', () => {
    expect(() => flatten(pieces.collar.path, 0)).toThrow(RangeError);
  });
  it('bounding box of a fixture fits the 175 x 90 mm limit', () => {
    for (const p of Object.values(pieces)) {
      const b = pathBounds(p.cutEdge);
      expect(b.width).toBeLessThanOrEqual(175);
      expect(b.height).toBeLessThanOrEqual(90);
    }
  });
});

describe('distance queries', () => {
  it('pointAt rejects distances outside the path', () => {
    expect(() => pointAt(pieces.collar.path, -0.5)).toThrow(RangeError);
    expect(() => pointAt(pieces.collar.path, 180.5)).toThrow(RangeError);
    expect(() => pointAt(pieces.collar.path, Number.NaN)).toThrow(RangeError);
  });

  it('reversal maps distance d to L - d and flips the tangent', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 180, noNaN: true }), (d) => {
        const r = reversePath(pieces.collar.path);
        const a = pointAt(pieces.collar.path, d);
        const b = pointAt(r, 180 - d);
        const ta = tangentAt(pieces.collar.path, Math.min(d, 179.999));
        const tb = tangentAt(r, Math.max(180 - Math.min(d, 179.999), 0));
        return Math.hypot(a.x - b.x, a.y - b.y) < 1e-9 && Math.hypot(ta.x + tb.x, ta.y + tb.y) < 1e-6;
      }),
      prop,
    );
  });

  it('cumulative arc length is non-decreasing and pointAt is continuous', () => {
    let prev = pointAt(pieces.collar.path, 0);
    for (let d = 0.5; d <= 180; d += 0.5) {
      const p = pointAt(pieces.collar.path, d);
      expect(Math.hypot(p.x - prev.x, p.y - prev.y)).toBeLessThanOrEqual(0.5 + 1e-9);
      prev = p;
    }
  });
});

describe('invariance under transforms', () => {
  it('rotation and translation preserve length; uniform scale multiplies it', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        fc.double({ min: -500, max: 500, noNaN: true }),
        fc.double({ min: -500, max: 500, noNaN: true }),
        fc.double({ min: 0.2, max: 5, noNaN: true }),
        (th, tx, ty, k) => {
          const rigid = transformPath(pieces.collar.path, similarity(th, 1, tx, ty));
          const scaled = transformPath(pieces.collar.path, similarity(th, k, tx, ty));
          return Math.abs(pathLength(rigid) - 180) < 1e-9 && Math.abs(pathLength(scaled) - 180 * k) < 1e-8 * k;
        },
      ),
      prop,
    );
  });

  it('rejects shear and reflection', () => {
    expect(() => transformPath(pieces.collar.path, { a: 1, b: 0, c: 0, d: -1, e: 0, f: 0 })).toThrow();
  });

  it('transformed points match transformed originals', () => {
    const m = similarity(0.7, 1, 12, -5);
    const q = transformPath(pieces.collar.path, m);
    const p = pointAt(pieces.collar.path, 100);
    const r = pointAt(q, 100);
    close(r.x, m.a * p.x + m.c * p.y + m.e, 1e-9);
    close(r.y, m.b * p.x + m.d * p.y + m.f, 1e-9);
  });
});

describe('walkPose', () => {
  it('puts the moving point on the reference point with equal tangents at every distance', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 179.9, noNaN: true }), (d) => {
        const pose = walkPose(pieces.neckline.path, pieces.collar.path, d);
        const m = pose.matrix;
        const p = pointAt(pieces.collar.path, d);
        const t = tangentAt(pieces.collar.path, d);
        const x = m.a * p.x + m.c * p.y + m.e;
        const y = m.b * p.x + m.d * p.y + m.f;
        const tx = m.a * t.x + m.c * t.y;
        const ty = m.b * t.x + m.d * t.y;
        const ref = pointAt(pieces.neckline.path, d);
        const rt = tangentAt(pieces.neckline.path, d);
        return Math.hypot(x - ref.x, y - ref.y) < 1e-9 && Math.hypot(tx - rt.x, ty - rt.y) < 1e-9;
      }),
      prop,
    );
  });

  it('is the identity at d = 0 for the fixtures (both start at the origin heading +x)', () => {
    const pose = walkPose(pieces.neckline.path, pieces.collar.path, 0);
    close(pose.matrix.e, 0, 1e-12);
    close(pose.matrix.f, 0, 1e-12);
    close(pose.theta, 0, 1e-12);
  });

  it('stops the shorter piece at its own end', () => {
    const pose = walkPose(pieces.neckline.path, pieces.collarEase.path, 100);
    expect(Number.isFinite(pose.matrix.e)).toBe(true);
  });
});

describe('projection', () => {
  it('recovers the distance of points on the curve', () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 179, noNaN: true }), (d) => {
        const p = pointAt(pieces.collar.path, d);
        const r = project(pieces.collar.path, p, { maxDistance: 1 });
        return r.ok && Math.abs(r.s - d) < 1e-5 && r.distance < 1e-6;
      }),
      prop,
    );
  });

  it('projects an off-curve point to the nearest point', () => {
    const p: AnalyticPath = { segs: [{ kind: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }] };
    const r = project(p, { x: 30, y: 7 }, { maxDistance: 10 });
    expect(r.ok && Math.abs(r.s - 30) < 1e-6 && Math.abs(r.distance - 7) < 1e-9).toBe(true);
  });

  it('breaks ties toward the lowest distance along the path', () => {
    // U shape: the point (5, 1) is 1 mm from both the first and the third side.
    const u = polylinePath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 2 }, { x: 0, y: 2 }]);
    const r = project(u, { x: 5, y: 1 }, { maxDistance: 5 });
    expect(r.ok).toBe(true);
    if (r.ok) close(r.s, 5, 1e-6);
  });

  it('rejects points beyond maxDistance and invalid input', () => {
    const p = pieces.collar.path;
    const far = project(p, { x: 0, y: 500 }, { maxDistance: 20 });
    expect(far.ok).toBe(false);
    if (!far.ok) expect(far.reason).toBe('too_far');
    const bad = project(p, { x: Number.NaN, y: 0 }, { maxDistance: 20 });
    expect(!bad.ok && bad.reason).toBe('invalid');
  });

  it('clamps to the ends (s = 0 or L) so callers can reject end points as notches', () => {
    const r = project(pieces.collar.path, { x: -30, y: 0 }, { maxDistance: 100 });
    expect(r.ok && r.s).toBe(0);
  });
});

describe('calibration and tracing', () => {
  it('computes mm per px from two points', () => {
    const c = calibrate({ x: 100, y: 100 }, { x: 400, y: 500 }, 100);
    expect(c.ok && c.value.mmPerPx).toBeCloseTo(0.2, 12); // 500 px for 100 mm
    expect(c.ok && c.value.pxDistance).toBe(500);
  });

  it('refuses coincident, too-close, non-finite and non-positive input', () => {
    const code = (r: ReturnType<typeof calibrate>) => (r.ok ? 'ok' : r.error.code);
    expect(code(calibrate({ x: 5, y: 5 }, { x: 5, y: 5 }, 100))).toBe('coincident_points');
    expect(code(calibrate({ x: 0, y: 0 }, { x: 3, y: 4 }, 100))).toBe('points_too_close');
    expect(code(calibrate({ x: 0, y: 0 }, { x: Number.NaN, y: 4 }, 100))).toBe('invalid_input');
    expect(code(calibrate({ x: 0, y: 0 }, { x: 300, y: 4 }, 0))).toBe('invalid_distance');
    expect(code(calibrate({ x: 0, y: 0 }, { x: 300, y: 4 }, -5))).toBe('invalid_distance');
  });

  it('1x and 2x image resolution give the same mm geometry', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.double({ min: 0, max: 1000, noNaN: true }), fc.double({ min: 0, max: 1000, noNaN: true })), { minLength: 2, maxLength: 12 }),
        fc.double({ min: 20, max: 500, noNaN: true }),
        (raw, known) => {
          const pts1: Pt[] = raw.map(([x, y], i) => ({ x: x + i * 2000, y }));
          const pts2: Pt[] = pts1.map((p) => ({ x: 2 * p.x, y: 2 * p.y }));
          const c1 = calibrate({ x: 10, y: 10 }, { x: 410, y: 10 }, known);
          const c2 = calibrate({ x: 20, y: 20 }, { x: 820, y: 20 }, known);
          if (!c1.ok || !c2.ok) return false;
          const a = traceToPath(pts1, c1.value);
          const b = traceToPath(pts2, c2.value);
          if (!a.ok || !b.ok) return false;
          return Math.abs(pathLength(a.value) - pathLength(b.value)) < 1e-9 * Math.max(1, pathLength(a.value));
        },
      ),
      prop,
    );
  });

  it('pxToMm uses a uniform scale', () => {
    const p = pxToMm({ mmPerPx: 0.25, pxDistance: 400, knownMm: 100 }, { x: 40, y: 80 });
    expect(p).toEqual({ x: 10, y: 20 });
  });

  it('reports insufficient points, zero-length segments and non-finite points with an index', () => {
    const cal = { mmPerPx: 1, pxDistance: 100, knownMm: 100 };
    const e = (pts: Pt[]) => {
      const r = traceToPath(pts, cal);
      return r.ok ? null : { code: r.error.code, index: r.error.index };
    };
    expect(e([{ x: 0, y: 0 }])).toEqual({ code: 'insufficient_points', index: 1 });
    expect(e([])).toEqual({ code: 'insufficient_points', index: 0 });
    expect(e([{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 5, y: 5 }])).toEqual({ code: 'zero_length_segment', index: 2 });
    expect(e([{ x: 0, y: 0 }, { x: Number.NaN, y: 5 }])).toEqual({ code: 'non_finite', index: 1 });
  });
});

describe('formatting and svg data', () => {
  it('formats with units and a real minus sign, never -0.0', () => {
    expect(formatMm(12)).toBe('12.0 mm');
    expect(formatMm(-12)).toBe('\u221212.0 mm');
    expect(formatSignedMm(12)).toBe('+12.0 mm');
    expect(formatSignedMm(-0.0001)).toBe('0.0 mm');
  });
  it('writes SVG path data starting with M', () => {
    expect(toSvgPathData(pieces.collar.path).startsWith('M')).toBe(true);
  });
});
