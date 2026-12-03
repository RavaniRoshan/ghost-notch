import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { caseInput, cases, pieces } from '../fixtures';
import { analyze, describeMismatch, pathLength, reverseWalk, similarity, suggestCorrection, swapReference, transformPath } from './index';
import type { IntervalInput } from './types';

const SEED = 20261203;
const NUM_RUNS = 200;
const prop = { seed: SEED, numRuns: NUM_RUNS };
const close = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

const withNotch = (input: IntervalInput, d: number): IntervalInput => ({ ...input, moving: { ...input.moving, notches: [d] } });

describe('signature case (hand-calculated)', () => {
  const input = caseInput(cases.signature);
  const a = analyze(input);

  it('has two 180 mm totals and +12 / -12 mm interval residuals', () => {
    close(a.totals.ref, 180);
    close(a.totals.moving, 180);
    close(a.rows[0]!.refLen, 72);
    close(a.rows[0]!.movLen, 84);
    close(a.rows[1]!.refLen, 108);
    close(a.rows[1]!.movLen, 96);
    close(a.rows[0]!.residual, 12);
    close(a.rows[1]!.residual, -12);
    expect(a.totals.compatible).toBe(true);
    expect(a.verdict).toBe('mismatch');
  });

  it('keeps the cumulative offset separate from the interval residual', () => {
    close(a.rows[0]!.cumOffset, 12);
    close(a.rows[1]!.cumOffset, 0); // cumulative returns to zero while the interval residual is -12
    close(a.rows[1]!.residual, -12);
  });

  it('stops at the shoulder and says the collar mark is 12.0 mm late from center back', () => {
    expect(a.firstMismatch?.landmark).toBe('Shoulder');
    const d = describeMismatch(input, a)!;
    expect(d).toMatchObject({ piece: 'Collar', mark: 'Shoulder', direction: 'late', fromEdge: 'Center back', observation: false });
    close(d.mm, 12);
    expect(d.text).toBe('On Collar, the shoulder mark is 12.0 mm late, measured from center back.');
  });

  it('suggests moving the collar mark 12 mm toward center back, and zero residuals after', () => {
    const s = suggestCorrection(input);
    expect(s.status).toBe('suggested');
    if (s.status !== 'suggested') return;
    close(s.delta, -12);
    close(s.fromD, 84);
    close(s.newD, 72);
    expect(s.text).toBe('Move the shoulder mark on Collar 12.0 mm toward center back, from 84.0 mm to 72.0 mm.');
    close(s.after.rows[0]!.residual, 0);
    close(s.after.rows[1]!.residual, 0);
    expect(s.after.verdict).toBe('match');
    // the curve and totals are untouched
    close(s.after.totals.moving, 180);
  });

  it('moving the mark by an arbitrary distance changes every affected readout', () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 179, noNaN: true }), (d) => {
        const r = analyze(withNotch(input, d));
        return Math.abs(r.rows[0]!.movLen - d) < 1e-12 && Math.abs(r.rows[1]!.movLen - (180 - d)) < 1e-9 && Math.abs(r.rows[0]!.residual - (d - 72)) < 1e-12;
      }),
      prop,
    );
  });
});

describe('collar mark at 80 mm', () => {
  const input = withNotch(caseInput(cases.signature), 80);
  it('gives +8 / -8 and a suggestion of -8', () => {
    const a = analyze(input);
    close(a.rows[0]!.residual, 8);
    close(a.rows[1]!.residual, -8);
    const s = suggestCorrection(input);
    expect(s.status === 'suggested' && s.delta).toBeCloseTo(-8, 12);
    expect(s.status === 'suggested' && s.newD).toBeCloseTo(72, 12);
  });
});

describe('tolerance edge', () => {
  it('a residual of exactly the tolerance is within it; just over is not', () => {
    const base = caseInput(cases.signature);
    expect(analyze(withNotch(base, 74)).verdict).toBe('match');
    expect(analyze(withNotch(base, 74.001)).verdict).toBe('mismatch');
  });
});

describe('discretion: ease and intent', () => {
  it('+6 declared on +6 excess gives zero residual, and clearing the intent changes the verdict', () => {
    const input = caseInput(cases.ease);
    const a = analyze(input);
    close(a.rows[0]!.residual, 0);
    close(a.rows[1]!.residual, 0);
    close(a.totals.moving, 186);
    expect(a.verdict).toBe('match');
    const cleared = analyze({ ...input, ease: [0, 0] });
    close(cleared.rows[0]!.residual, 6);
    expect(cleared.verdict).toBe('mismatch');
    const s = suggestCorrection({ ...input, ease: [0, 0] });
    expect(s.status === 'refused' && s.reason).toBe('totals_incompatible');
  });

  it('unconfirmed intent turns a mismatch into an observation and refuses to correct', () => {
    const input = { ...caseInput(cases.signature), intentConfirmed: false };
    expect(analyze(input).verdict).toBe('observation');
    expect(describeMismatch(input)!.observation).toBe(true);
    expect(describeMismatch(input)!.text.startsWith('Observation')).toBe(true);
    const s = suggestCorrection(input);
    expect(s.status === 'refused' && s.reason).toBe('intent_unconfirmed');
  });

  it('a true total-length mismatch cannot be fixed by moving a notch', () => {
    const input = caseInput(cases.totalMismatch);
    const a = analyze(input);
    close(a.totals.residual, 12);
    expect(a.totals.compatible).toBe(false);
    const s = suggestCorrection(input);
    expect(s.status).toBe('refused');
    if (s.status === 'refused') {
      expect(s.reason).toBe('totals_incompatible');
      expect(s.stillDiffers.length).toBeGreaterThan(0);
      expect(s.text).toContain('Leave the paper pattern for review');
    }
    // no notch position makes it match
    for (let d = 1; d < 192; d += 1) expect(analyze(withNotch(input, d)).verdict).not.toBe('match');
  });

  it('refuses with out_of_trace when the corrected mark would leave its neighbours', () => {
    // ease [-20, +20]: expected collar mark at 72 - 20 = 52 from start; offset is 84-72+20 = +32, so newD = 52. In range.
    // ease [60, -60]: expected mark at 132, which is beyond the 180 - ... neighbours only if > L. Use ease that puts it past the end.
    const input = { ...caseInput(cases.signature), ease: [-80, 80] };
    // residual0 = 84-72+80 = 92 ; newD = 84 - 92 = -8, outside (0, 180)
    const s = suggestCorrection(input);
    expect(s.status === 'refused' && s.reason).toBe('out_of_trace');
  });

  it('refuses with residuals_dont_cancel when one move cannot fix several intervals', () => {
    // 4 landmarks (2 notches). Reference 60/60/60, moving 72/48/60: residuals +12/-12/0 cancel by moving notch 1.
    // Moving 72/54/54 vs reference 60/60/60: residuals +12/-6/-6. Moving notch 1 by -12 gives 0/+6/-6 (still off).
    const mk = (name: string, notches: number[]) => ({ name, path: pieces.collar.path, length: 180, notches });
    const input: IntervalInput = {
      reference: mk('Ref', [60, 120]),
      moving: mk('Mov', [72, 126]),
      landmarks: ['A', 'B', 'C', 'D'],
      ease: [0, 0, 0],
      tolerance: 2,
      intentConfirmed: true,
    };
    const s = suggestCorrection(input);
    expect(s.status === 'refused' && s.reason).toBe('residuals_dont_cancel');
    if (s.status === 'refused') expect(s.stillDiffers.length).toBeGreaterThan(0);
  });

  it('a multi-notch case that one move can fix is fixed', () => {
    const mk = (name: string, notches: number[]) => ({ name, path: pieces.collar.path, length: 180, notches });
    const input: IntervalInput = {
      reference: mk('Ref', [60, 120]),
      moving: mk('Mov', [72, 120]),
      landmarks: ['A', 'B', 'C', 'D'],
      ease: [0, 0, 0],
      tolerance: 2,
      intentConfirmed: true,
    };
    const s = suggestCorrection(input);
    expect(s.status === 'suggested' && s.notchIndex).toBe(0);
    expect(s.status === 'suggested' && s.newD).toBeCloseTo(60, 12);
  });

  it('reports nothing to correct on a match', () => {
    expect(suggestCorrection(withNotch(caseInput(cases.signature), 72)).status).toBe('nothing_to_correct');
  });

  it('rejects inconsistent shapes loudly', () => {
    const input = caseInput(cases.signature);
    expect(() => analyze({ ...input, ease: [0] })).toThrow();
    expect(() => analyze(withNotch(input, 200))).toThrow();
  });
});

describe('reversal and reference swap', () => {
  const input = caseInput(cases.signature);

  it('reversed walk maps the numbers as in CONTRACT table C', () => {
    const r = reverseWalk(input);
    const a = analyze(r);
    expect(r.landmarks).toEqual(['Front', 'Shoulder', 'Center back']);
    close(r.reference.notches[0]!, 108);
    close(r.moving.notches[0]!, 96);
    close(a.rows[0]!.residual, -12);
    close(a.rows[1]!.residual, 12);
    close(a.rows[0]!.cumOffset, -12);
    close(a.rows[1]!.cumOffset, 0);
    const d = describeMismatch(r, a)!;
    expect(d.direction).toBe('early');
    expect(d.text).toBe('On Collar, the shoulder mark is 12.0 mm early, measured from front.');
    const s = suggestCorrection(r);
    expect(s.status === 'suggested' && s.delta).toBeCloseTo(12, 12);
    expect(s.status === 'suggested' && s.newD).toBeCloseTo(108, 12);
  });

  it('swapped reference negates every residual (CONTRACT table D)', () => {
    const a = analyze(swapReference(input));
    close(a.rows[0]!.residual, -12);
    close(a.rows[1]!.residual, 12);
    const d = describeMismatch(swapReference(input))!;
    expect(d.text).toBe('On Neckline, the shoulder mark is 12.0 mm early, measured from center back.');
    const s = suggestCorrection(swapReference(input));
    expect(s.status === 'suggested' && s.delta).toBeCloseTo(12, 12);
  });

  it('swap negates ease so the intent is kept', () => {
    const e = caseInput(cases.ease);
    const sw = swapReference(e);
    expect(sw.ease).toEqual([-6, 0]);
    close(analyze(sw).rows[0]!.residual, 0);
    close(analyze(sw).rows[1]!.residual, 0);
  });

  it('property: reversal keeps each interval residual and the verdict; swap negates residuals', () => {
    const arb = fc.record({
      notchRef: fc.double({ min: 5, max: 175, noNaN: true }),
      notchMov: fc.double({ min: 5, max: 175, noNaN: true }),
      e0: fc.double({ min: -10, max: 10, noNaN: true }),
      e1: fc.double({ min: -10, max: 10, noNaN: true }),
      tol: fc.double({ min: 0.1, max: 8, noNaN: true }),
      confirmed: fc.boolean(),
    });
    fc.assert(
      fc.property(arb, (v) => {
        const base: IntervalInput = {
          ...input,
          reference: { ...input.reference, notches: [v.notchRef] },
          moving: { ...input.moving, notches: [v.notchMov] },
          ease: [v.e0, v.e1],
          tolerance: v.tol,
          intentConfirmed: v.confirmed,
        };
        const a = analyze(base);
        const r = analyze(reverseWalk(base));
        const w = analyze(swapReference(base));
        const same = (x: number, y: number) => Math.abs(x - y) < 1e-9;
        const revOk = same(r.rows[0]!.residual, a.rows[1]!.residual) && same(r.rows[1]!.residual, a.rows[0]!.residual) && r.verdict === a.verdict && same(r.totals.residual, a.totals.residual);
        const swapOk = same(w.rows[0]!.residual, -a.rows[0]!.residual) && same(w.rows[1]!.residual, -a.rows[1]!.residual) && w.verdict === a.verdict;
        const involution = JSON.stringify(reverseWalk(reverseWalk(base)).moving.notches.map((d) => Math.round(d * 1e6))) === JSON.stringify(base.moving.notches.map((d) => Math.round(d * 1e6)));
        return revOk && swapOk && involution;
      }),
      prop,
    );
  });

  it('property: a suggested move always yields a match, and never changes totals', () => {
    fc.assert(
      fc.property(fc.double({ min: 3, max: 177, noNaN: true }), fc.double({ min: 0.5, max: 6, noNaN: true }), (d, tol) => {
        const base = { ...withNotch(input, d), tolerance: tol };
        const s = suggestCorrection(base);
        if (s.status === 'nothing_to_correct') return Math.abs(d - 72) <= tol + 1e-9;
        return s.status === 'suggested' && s.after.verdict === 'match' && Math.abs(s.after.totals.moving - 180) < 1e-9 && Math.abs(s.newD - 72) < 1e-9;
      }),
      prop,
    );
  });
});

describe('transformations', () => {
  it('translating or rotating both traces leaves every reading unchanged; display scale is not a measurement', () => {
    const input = caseInput(cases.signature);
    fc.assert(
      fc.property(
        fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        (th, tx, ty) => {
          const m = similarity(th, 1, tx, ty);
          const moved: IntervalInput = {
            ...input,
            reference: { ...input.reference, path: transformPath(input.reference.path, m) },
            moving: { ...input.moving, path: transformPath(input.moving.path, m) },
          };
          const a = analyze(input);
          const b = analyze(moved);
          return (
            Math.abs(pathLength(moved.reference.path) - 180) < 1e-9 &&
            a.rows.every((r, i) => Math.abs(r.residual - b.rows[i]!.residual) < 1e-12 && Math.abs(r.cumOffset - b.rows[i]!.cumOffset) < 1e-12) &&
            a.verdict === b.verdict
          );
        },
      ),
      prop,
    );
  });
});
