import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { similarity, transformPath } from '../geometry';
import { initialState, reducer } from '../state';
import type { Action, AppState, PieceInput } from '../state';
import { PAGE_MM, slipSafeArea } from '../shared/page';
import { SLIP } from '../shared';
import { DRAW_MAX_H, DRAW_W } from './drawing';
import { ORIGINAL_FILE, ORIGINAL_IDS, buildOriginal } from './originals';
import { originalSvgText } from './printableSvg';
import { planSlip } from './slip';
import type { SlipPlan } from './slip';

const run = (s: AppState, ...as: Action[]) => as.reduce(reducer, s);
const slipOf = (p: SlipPlan) => {
  if (p.kind !== 'slip') throw new Error(`expected a slip, got ${p.kind}`);
  return p;
};

describe('slip from state', () => {
  it('has no slip until a correction is applied, and says how to get one', () => {
    const p = planSlip(initialState());
    expect(p.kind).toBe('none');
    if (p.kind === 'none') {
      expect(p.message).toMatch(/No correction has been applied/);
      expect(p.hint).toMatch(/Apply correction/);
    }
  });

  it('after Apply correction: old mark 84, new mark 72, 12.0 mm toward center back', () => {
    const s = run(initialState(), { type: 'PREVIEW_CORRECTION' }, { type: 'APPLY_CORRECTION' });
    const p = slipOf(planSlip(s));
    expect(p.piece).toBe('Collar');
    expect(p.changes).toHaveLength(1);
    const c = p.changes[0]!;
    expect(c.oldD).toBeCloseTo(84, 9);
    expect(c.newD).toBeCloseTo(72, 9);
    expect(c.movement).toBe('12.0 mm toward center back');
    expect(p.mode).toBe('full');
    expect(p.limit).toBeNull();
    expect(p.transfer.join(' ')).toMatch(/72\.0 mm from Center back/);
    const old = p.drawing!.marks.find((m) => m.kind === 'old')!;
    const nu = p.drawing!.marks.find((m) => m.kind === 'new')!;
    expect(old.testid).toBe('slip-old-mark');
    expect(nu.testid).toBe('slip-new-mark');
    expect(Math.hypot(old.x - nu.x, old.y - nu.y)).toBeGreaterThan(8); // 12 mm of line apart, chord a bit shorter
    expect(Math.hypot(old.x - nu.x, old.y - nu.y)).toBeLessThanOrEqual(12.0001);
  });

  it('after a manual mark at 80: old 84, new 80, 4.0 mm toward center back', () => {
    const p = slipOf(planSlip(run(initialState(), { type: 'SET_NOTCH', index: 0, d: 80 })));
    expect(p.changes[0]!.oldD).toBeCloseTo(84, 9);
    expect(p.changes[0]!.newD).toBeCloseTo(80, 9);
    expect(p.changes[0]!.movement).toBe('4.0 mm toward center back');
  });

  it('the printed new mark follows the working copy, not a stored value', () => {
    const a = slipOf(planSlip(run(initialState(), { type: 'SET_NOTCH', index: 0, d: 80 })));
    const b = slipOf(planSlip(run(initialState(), { type: 'SET_NOTCH', index: 0, d: 70 })));
    const nx = (p: typeof a) => p.drawing!.marks.find((m) => m.kind === 'new')!;
    expect(nx(a).x).not.toBeCloseTo(nx(b).x, 1);
    // undo returns to "no slip"
    const undone = run(initialState(), { type: 'SET_NOTCH', index: 0, d: 80 }, { type: 'UNDO' });
    expect(planSlip(undone).kind).toBe('none');
  });

  it('a reversed walk measures from Front but the mark still moves toward center back', () => {
    const s = run(initialState(), { type: 'SET_WALK_REVERSED', reversed: true }, { type: 'PREVIEW_CORRECTION' }, { type: 'APPLY_CORRECTION' });
    const p = slipOf(planSlip(s));
    expect(p.changes[0]!.movement).toBe('12.0 mm toward center back');
    expect(p.changes[0]!.oldD).toBeCloseTo(96, 9);
    expect(p.changes[0]!.newD).toBeCloseTo(108, 9);
    expect(p.start).toBe('Front');
  });
});

describe('slip geometry and page', () => {
  const applied = run(initialState(), { type: 'PREVIEW_CORRECTION' }, { type: 'APPLY_CORRECTION' });

  it('every drawn element lies inside the drawing box, which lies inside the safe area on A4 and Letter', () => {
    const d = slipOf(planSlip(applied)).drawing!;
    expect(d.width).toBe(DRAW_W);
    expect(d.height).toBeLessThanOrEqual(DRAW_MAX_H);
    expect(d.extents.minX).toBeGreaterThanOrEqual(0);
    expect(d.extents.minY).toBeGreaterThanOrEqual(0);
    expect(d.extents.maxX).toBeLessThanOrEqual(d.width + 1e-9);
    expect(d.extents.maxY).toBeLessThanOrEqual(d.height + 1e-9);
    for (const m of d.marks) {
      expect(m.x).toBeGreaterThan(0);
      expect(m.x).toBeLessThan(d.width);
      expect(m.y).toBeGreaterThan(0);
      expect(m.y).toBeLessThan(d.height);
    }
    for (const paper of ['A4', 'Letter'] as const) {
      const a = slipSafeArea(paper);
      const page = PAGE_MM[paper];
      expect(a.x).toBeGreaterThanOrEqual(SLIP.marginMm - 1e-9);
      expect(a.y).toBeGreaterThanOrEqual(SLIP.marginMm - 1e-9);
      expect(a.x + a.width).toBeLessThanOrEqual(page.width - SLIP.marginMm + 1e-9);
      expect(a.y + a.height).toBeLessThanOrEqual(page.height - SLIP.marginMm + 1e-9);
      expect(a.x + d.extents.minX).toBeGreaterThanOrEqual(SLIP.marginMm - 1e-9);
      expect(a.x + d.extents.maxX).toBeLessThanOrEqual(page.width - SLIP.marginMm + 1e-9);
      expect(a.y + d.extents.maxY).toBeLessThanOrEqual(a.y + a.height);
    }
  });

  it('draws the stitching line in true mm: the polyline is 180 mm long', () => {
    const d = slipOf(planSlip(applied)).drawing!;
    const pts = d.line.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
    expect(len).toBeGreaterThan(179.9);
    expect(len).toBeLessThan(180.01);
  });

  it('the two registration references are the two ends of the line', () => {
    const d = slipOf(planSlip(applied)).drawing!;
    const regs = d.marks.filter((m) => m.kind === 'reg');
    expect(regs.map((r) => r.testid)).toEqual(['slip-registration-1', 'slip-registration-2']);
    const first = d.line.split(' ')[0]!.split(',').map(Number);
    expect(regs[0]!.x).toBeCloseTo(first[0]!, 2);
    expect(regs[0]!.y).toBeCloseTo(first[1]!, 2);
  });
});

describe('imported work: patch or measured transfer, never a silent shrink', () => {
  const big = (p: PieceInput, k: number): PieceInput => ({
    ...p,
    source: 'imported',
    estimate: true,
    analytic: transformPath(p.analytic!, similarity(0, k, 0, 0)),
    cutEdge: null,
    notches: p.notches.map((d) => d * k),
  });
  const base = (): AppState => {
    const s = initialState();
    return run(
      s,
      { type: 'SET_PIECE', piece: big(s.pieces[0], 2) },
      { type: 'SET_PIECE', piece: big(s.pieces[1], 2) },
      { type: 'SET_INTENT_CONFIRMED', value: true },
    );
  };

  it('ends too far apart and no unmoved mark: transfer instruction plus the named limit', () => {
    const s = run(base(), { type: 'SET_NOTCH', index: 0, d: 150 });
    const p = slipOf(planSlip(s));
    expect(p.estimate).toBe(true);
    expect(p.mode).toBe('transfer');
    expect(p.drawing).toBeNull();
    expect(p.limit).toMatch(/never shrinks/);
    expect(p.limit).toMatch(/360\.0 mm apart/);
    expect(p.transfer[0]).toMatch(/150\.0 mm from Center back/);
    expect(p.transfer[1]).toMatch(/210\.0 mm from Front/);
  });

  it('a local patch at 1:1 when an unmoved mark and an end bracket the repair', () => {
    const s0 = base();
    const s = run(
      s0,
      { type: 'SET_LANDMARKS', names: ['Center back', 'Shoulder', 'Armhole', 'Front'] },
      { type: 'SET_PIECE_NOTCHES', pieceId: s0.pieces[0].id, notches: [100, 140] },
      { type: 'SET_PIECE_NOTCHES', pieceId: s0.pieces[1].id, notches: [100, 130] },
      { type: 'SET_NOTCH', index: 0, d: 90 },
    );
    const p = slipOf(planSlip(s));
    expect(p.mode).toBe('patch');
    expect(p.limit).toBeNull();
    const d = p.drawing!;
    expect(d.marks.filter((m) => m.kind === 'reg')).toHaveLength(2);
    expect(d.extents.maxX).toBeLessThanOrEqual(DRAW_W);
    // the patch is the 130 mm between the references, not the 360 mm line
    const pts = d.line.split(' ').map((q) => q.split(',').map(Number) as [number, number]);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
    expect(len).toBeGreaterThan(129.5);
    expect(len).toBeLessThan(130.01);
  });

  it('ends not identifiable and nothing unmoved: transfer with that specific reason', () => {
    const s0 = initialState();
    const s = run(s0, { type: 'SET_ENDS_IDENTIFIABLE', pieceId: s0.pieces[1].id, value: false }, { type: 'SET_NOTCH', index: 0, d: 80 });
    const p = slipOf(planSlip(s));
    expect(p.mode).toBe('transfer');
    expect(p.limit).toMatch(/cannot be found on the paper pattern/);
    expect(p.transfer[0]).toMatch(/80\.0 mm from Center back/);
  });
});

describe('printable originals', () => {
  it.each(ORIGINAL_IDS)('%s fits the safe area, has a 50 mm bar, and the committed file is current', (id) => {
    const sheet = buildOriginal(id);
    expect(sheet.width).toBe(SLIP.safeWidthMm);
    expect(sheet.height).toBeLessThanOrEqual(SLIP.safeHeightMm);
    expect(sheet.drawing.extents.maxX).toBeLessThanOrEqual(DRAW_W);
    const svg = originalSvgText(id);
    expect(svg).toContain(`width="${sheet.width}mm"`);
    const file = readFileSync(new URL(`../../public/printables/${ORIGINAL_FILE[id]}`, import.meta.url), 'utf8');
    expect(file).toBe(svg);
  });
});
