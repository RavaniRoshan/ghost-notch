import { describe, expect, it } from 'vitest';
import { CUT_OFFSET_MM, LANDMARKS, caseInput, cases, pieces } from './index';
import { analyze, pathBounds, pathLength, pointAt, project } from '../geometry';
import { SLIP } from '../shared/page';

describe('fixtures', () => {
  it('neckline and collar are each 180 mm with notches at 72 and 84 mm', () => {
    expect(Math.abs(pathLength(pieces.neckline.path) - 180)).toBeLessThan(1e-9);
    expect(Math.abs(pathLength(pieces.collar.path) - 180)).toBeLessThan(1e-9);
    expect(pieces.neckline.notches).toEqual([72]);
    expect(pieces.collar.notches).toEqual([84]);
    expect(LANDMARKS).toEqual(['Center back', 'Shoulder', 'Front']);
  });

  it('notch points lie on the curves at the stated arc length', () => {
    for (const p of [pieces.neckline, pieces.collar, pieces.collarEase, pieces.collarLong]) {
      const q = pointAt(p.path, p.notches[0]!);
      expect(Math.hypot(q.x - p.notchPoints[0]!.x, q.y - p.notchPoints[0]!.y)).toBeLessThan(1e-9);
    }
  });

  it('the two curves are visibly different (more than 5 mm apart somewhere)', () => {
    let worst = 0;
    for (let d = 0; d <= 180; d += 5) {
      const a = pointAt(pieces.neckline.path, d);
      const b = pointAt(pieces.collar.path, d);
      worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y));
    }
    expect(worst).toBeGreaterThan(5);
  });

  it('the cut edge is 10 mm from the stitching line and is not part of any measurement', () => {
    expect(CUT_OFFSET_MM).toBe(10);
    for (const d of [10, 50, 100, 150]) {
      const q = pointAt(pieces.collar.cutEdge, d);
      const r = project(pieces.collar.path, q, { maxDistance: 20 });
      expect(r.ok && Math.abs(r.distance - 10)).toBeLessThan(1e-4);
    }
  });

  it('every piece including its cut edge fits the slip safe area with room for the 50 mm bar', () => {
    for (const p of Object.values(pieces)) {
      const b = pathBounds(p.cutEdge);
      const all = pathBounds(p.path);
      expect(Math.max(b.width, all.width)).toBeLessThanOrEqual(175);
      expect(Math.max(b.height, all.height) + SLIP.barMm).toBeLessThanOrEqual(SLIP.safeHeightMm);
      expect(p.bbox.width).toBeLessThanOrEqual(175);
      expect(p.bbox.height).toBeLessThanOrEqual(90);
    }
  });

  it('named cases analyse as documented', () => {
    expect(analyze(caseInput(cases.signature)).verdict).toBe('mismatch');
    expect(analyze(caseInput(cases.ease)).verdict).toBe('match');
    const t = analyze(caseInput(cases.totalMismatch));
    expect(t.totals.compatible).toBe(false);
    expect(cases.signature.tolerance).toBe(2);
  });
});
