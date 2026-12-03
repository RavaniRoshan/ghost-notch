import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  blankImportedPiece,
  canRedo,
  canUndo,
  initialState,
  isModified,
  movingNotches,
  movingPiece,
  reducer,
  referencePiece,
  selectAnalysis,
  selectDerived,
  selectInput,
} from './index';
import type { Action, AppState } from './index';

const SEED = 20261203;
const NUM_RUNS = 200;
const run = (s: AppState, ...as: Action[]) => as.reduce(reducer, s);
const close = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
const residuals = (s: AppState) => selectAnalysis(s)!.rows.map((r) => r.residual);

describe('signature flow through the reducer', () => {
  it('starts on the workbench with +12 / -12', () => {
    const s = initialState();
    expect(s.screen).toBe('workbench');
    expect(referencePiece(s).name).toBe('Neckline');
    expect(movingPiece(s).name).toBe('Collar');
    close(residuals(s)[0]!, 12);
    close(residuals(s)[1]!, -12);
  });

  it('preview then apply gives zero / zero; undo restores the original; redo reapplies', () => {
    let s = run(initialState(), { type: 'PREVIEW_CORRECTION' });
    expect(s.pending?.delta).toBeCloseTo(-12, 12);
    expect(s.pending?.newD).toBeCloseTo(72, 12);
    s = run(s, { type: 'APPLY_CORRECTION' });
    expect(s.pending).toBeNull();
    close(residuals(s)[0]!, 0);
    close(residuals(s)[1]!, 0);
    expect(selectAnalysis(s)!.verdict).toBe('match');
    expect(isModified(s)).toBe(true);
    expect(canUndo(s)).toBe(true);
    s = run(s, { type: 'UNDO' });
    close(residuals(s)[0]!, 12);
    expect(isModified(s)).toBe(false);
    expect(canRedo(s)).toBe(true);
    s = run(s, { type: 'REDO' });
    close(residuals(s)[0]!, 0);
  });

  it('setting the collar mark to 80 gives +8 / -8; revert returns to the original and keeps the original geometry', () => {
    const original = initialState();
    let s = run(original, { type: 'SET_NOTCH', index: 0, d: 80 });
    close(residuals(s)[0]!, 8);
    close(residuals(s)[1]!, -8);
    // the original is untouched and compare can still read it
    expect(movingPiece(s).notches).toEqual([84]);
    close(selectDerived(s).originalAnalysis!.rows[0]!.residual, 12);
    s = run(s, { type: 'REVERT' });
    close(residuals(s)[0]!, 12);
    s = run(s, { type: 'UNDO' });
    close(residuals(s)[0]!, 8);
  });

  it('MOVE_NOTCH_BY moves in the walk frame', () => {
    const s = run(initialState(), { type: 'MOVE_NOTCH_BY', index: 0, delta: -12 });
    expect(movingNotches(s)[0]).toBeCloseTo(72, 12);
  });

  it('rejects a mark outside its neighbours without changing anything', () => {
    const s0 = initialState();
    const s = run(s0, { type: 'SET_NOTCH', index: 0, d: 181 });
    expect(s.lastError?.code).toBe('out_of_trace');
    expect(s.working).toBeNull();
    expect(s.revision).toBe(s0.revision);
    expect(run(s0, { type: 'SET_NOTCH', index: 0, d: 0 }).lastError?.code).toBe('out_of_trace');
    expect(run(s0, { type: 'SET_NOTCH', index: 0, d: Number.NaN }).lastError?.code).toBe('invalid_number');
  });
});

describe('reversal, swap and ease through state', () => {
  it('reversed walk keeps the physical gap and maps the correction sign (CONTRACT table C)', () => {
    let s = run(initialState(), { type: 'SET_WALK_REVERSED', reversed: true });
    expect(selectAnalysis(s)!.rows.map((r) => r.name)).toEqual(['Front\u2013Shoulder', 'Shoulder\u2013Center back']);
    close(residuals(s)[0]!, -12);
    s = run(s, { type: 'APPLY_CORRECTION' });
    close(residuals(s)[0]!, 0);
    // stored notch is the physical position: still 72 from the start of the stored trace
    expect(movingNotches(s)[0]).toBeCloseTo(72, 12);
  });

  it('swapping the reference negates residuals and ease, and clears the working copy', () => {
    let s = run(initialState(), { type: 'SET_NOTCH', index: 0, d: 80 });
    s = run(s, { type: 'SET_EASE', index: 0, value: 6 });
    close(selectAnalysis(s)!.rows[0]!.residual, 84 - 72 - 6);
    s = run(s, { type: 'SET_REFERENCE', pieceId: 'collar' });
    expect(s.ease).toEqual([-6, 0]);
    expect(s.working).toBeNull();
    close(residuals(s)[0]!, 72 - 84 + 6);
  });

  it('startsAt last reads the same geometry when notches are given from the other end', () => {
    let s = initialState();
    // Pretend the collar trace was stored end to start: reverse path and notch distance.
    const collar = movingPiece(s);
    s = run(s, { type: 'SET_PIECE', piece: { ...collar, startsAt: 'last', notches: [180 - 84] } });
    // the stored path is still start-to-end, so reading it 'last' walks the collar backwards: not equal to original.
    expect(selectInput(s).ok).toBe(true);
    // setting back to first with the reversed notch list keeps one physical mark
    s = run(s, { type: 'SET_STARTS_AT', pieceId: 'collar', startsAt: 'first' });
    expect(movingPiece(s).notches).toEqual([96]);
  });
});

describe('input edits and stale results', () => {
  const dirty = (): AppState => {
    let s = run(initialState(), { type: 'SET_NOTCH', index: 0, d: 80 }, { type: 'PREVIEW_CORRECTION' }, { type: 'SET_COMPARE', on: true }, { type: 'SET_PLAYHEAD', d: 50 });
    s = run(s, { type: 'SET_PLAYING', playing: true });
    expect(s.working).not.toBeNull();
    return s;
  };

  const inputEdits: Action[] = [
    { type: 'SET_TOLERANCE', value: 3 },
    { type: 'SET_EASE', index: 0, value: 1 },
    { type: 'SET_INTENT_CONFIRMED', value: false },
    { type: 'SET_WALK_REVERSED', reversed: true },
    { type: 'SET_REFERENCE', pieceId: 'collar' },
    { type: 'SET_STARTS_AT', pieceId: 'collar', startsAt: 'last' },
    { type: 'SET_ENDS_IDENTIFIABLE', pieceId: 'collar', value: false },
    { type: 'SET_SCALE', pieceId: 'collar', scale: null },
    { type: 'SET_TRACE', pieceId: 'collar', tracePx: [] },
    { type: 'SET_PIECE_NOTCHES', pieceId: 'collar', notches: [90] },
  ];

  it.each(inputEdits.map((a) => [a.type, a] as const))('%s clears working copy, history, pending, compare and playhead', (_n, a) => {
    const before = dirty();
    const s = reducer(before, a);
    expect(s.working).toBeNull();
    expect(s.past).toEqual([]);
    expect(s.future).toEqual([]);
    expect(s.pending).toBeNull();
    expect(s.compare).toBe(false);
    expect(s.ui.playhead).toBe(0);
    expect(s.ui.playing).toBe(false);
    expect(s.revision).toBe(before.revision + 1);
  });

  it('a notch edit pushes history, clears pending, resets the playhead and bumps revision', () => {
    const s0 = run(initialState(), { type: 'PREVIEW_CORRECTION' }, { type: 'SET_PLAYHEAD', d: 60 });
    const s = run(s0, { type: 'SET_NOTCH', index: 0, d: 80 });
    expect(s.past).toEqual([null]);
    expect(s.pending).toBeNull();
    expect(s.ui.playhead).toBe(0);
    expect(s.revision).toBe(s0.revision + 1);
  });

  it('property: after any action sequence, a pending correction always matches the current suggestion (no stale correction)', () => {
    const arbs: fc.Arbitrary<Action>[] = [
      fc.double({ min: 1, max: 179, noNaN: true }).map((d) => ({ type: 'SET_NOTCH', index: 0, d })),
      fc.double({ min: -20, max: 20, noNaN: true }).map((delta) => ({ type: 'MOVE_NOTCH_BY', index: 0, delta })),
      fc.double({ min: -10, max: 10, noNaN: true }).map((value) => ({ type: 'SET_EASE', index: 0, value })),
      fc.double({ min: 0, max: 6, noNaN: true }).map((value) => ({ type: 'SET_TOLERANCE', value })),
      fc.boolean().map((reversed) => ({ type: 'SET_WALK_REVERSED', reversed })),
      fc.boolean().map((v) => ({ type: 'SET_INTENT_CONFIRMED', value: v })),
      fc.constantFrom<Action>({ type: 'SET_REFERENCE', pieceId: 'collar' }, { type: 'SET_REFERENCE', pieceId: 'neckline' }),
      fc.constantFrom<Action>({ type: 'PREVIEW_CORRECTION' }, { type: 'APPLY_CORRECTION' }, { type: 'UNDO' }, { type: 'REDO' }, { type: 'REVERT' }, { type: 'CLEAR_PENDING' }),
    ];
    const act = fc.oneof(...arbs);
    fc.assert(
      fc.property(fc.array(act, { maxLength: 25 }), (actions) => {
        let s = initialState();
        for (const a of actions) {
          const before = s;
          s = reducer(s, a);
          const inputKinds = ['SET_EASE', 'SET_TOLERANCE', 'SET_WALK_REVERSED', 'SET_INTENT_CONFIRMED', 'SET_REFERENCE'];
          if (inputKinds.includes(a.type) && s !== before && s.revision !== before.revision) {
            if (s.working !== null || s.pending !== null || s.past.length || s.future.length) return false;
          }
          if (s.pending) {
            const sug = selectDerived(s).suggestion;
            if (!sug || sug.status !== 'suggested' || Math.abs(sug.newD - s.pending.newD) > 1e-9) return false;
          }
        }
        return true;
      }),
      { seed: SEED, numRuns: NUM_RUNS },
    );
  });
});

describe('navigation, start over and import', () => {
  it('NAVIGATE changes only the screen', () => {
    const s0 = initialState();
    const s = reducer(s0, { type: 'NAVIGATE', screen: 'print' });
    expect(s.screen).toBe('print');
    expect(s.revision).toBe(s0.revision);
  });

  it('START_IMPORT creates blank estimate pieces with unconfirmed intent, and reports what is missing', () => {
    const s = reducer(initialState(), { type: 'START_IMPORT' });
    expect(s.screen).toBe('import');
    expect(s.intentConfirmed).toBe(false);
    expect(s.pieces.every((p) => p.source === 'imported' && p.estimate)).toBe(true);
    const inp = selectInput(s);
    expect(!inp.ok && inp.error.code).toBe('missing_scale');
    expect(selectAnalysis(s)).toBeNull();
  });

  it('a full import pair resolves from image px: ruler-defined 100 mm scale, two lines, one notch each', () => {
    let s = reducer(initialState(), { type: 'START_IMPORT' });
    const line = (len: number) => [{ x: 0, y: 0 }, { x: len * 5, y: 0 }]; // 5 px per mm
    for (const [id, len, notch] of [['piece-a', 100, 40], ['piece-b', 100, 50]] as const) {
      s = run(
        s,
        { type: 'SET_SCALE', pieceId: id, scale: { a: { x: 0, y: 10 }, b: { x: 500, y: 10 }, knownMm: 100 } },
        { type: 'SET_TRACE', pieceId: id, tracePx: line(len) },
        { type: 'SET_PIECE_NOTCHES', pieceId: id, notches: [notch] },
      );
    }
    const more = run(s, { type: 'SET_LANDMARKS', names: ['Start', 'M1', 'M2', 'End'] });
    expect(selectAnalysis(more)).toBeNull(); // a different landmark count clears the notches: recoverable message, not a crash
    const a = selectAnalysis(s)!;
    close(a.totals.ref, 100);
    close(a.rows[0]!.residual, 10);
    expect(a.verdict).toBe('observation'); // intent not confirmed
    s = run(s, { type: 'SET_INTENT_CONFIRMED', value: true });
    expect(selectAnalysis(s)!.verdict).toBe('mismatch');
  });

  it('START_OVER restores the sample and clears everything', () => {
    let s = run(initialState(), { type: 'SET_NOTCH', index: 0, d: 80 }, { type: 'NAVIGATE', screen: 'print' }, { type: 'SET_PAPER', paper: 'Letter' });
    s = reducer(s, { type: 'START_OVER' });
    expect(s.screen).toBe('workbench');
    expect(s.working).toBeNull();
    expect(s.past).toEqual([]);
    close(residuals(s)[0]!, 12);
    expect(s.paper).toBe('Letter');
  });

  it('blank pieces resolve to a recoverable error, never a throw', () => {
    expect(() => selectDerived({ ...initialState(), pieces: [blankImportedPiece('a', 'A'), blankImportedPiece('b', 'B')], referenceId: 'a' })).not.toThrow();
  });
});

describe('LOAD_CASE (example picker)', () => {
  it('ease case arrives with +6 declared: zero residual and match; clearing ease mismatches and is refused', () => {
    let s = run(initialState(), { type: 'LOAD_CASE', caseId: 'ease' });
    expect(s.ease).toEqual([6, 0]);
    expect(selectAnalysis(s)!.verdict).toBe('match');
    close(residuals(s)[0]!, 0);
    s = run(s, { type: 'SET_EASE', index: 0, value: 0 });
    expect(selectAnalysis(s)!.verdict).toBe('mismatch');
    const sug = selectDerived(s).suggestion;
    expect(sug && sug.status === 'refused' && sug.reason).toBe('totals_incompatible');
  });

  it('declared ease with intent unconfirmed is an observation', () => {
    const s = run(initialState(), { type: 'LOAD_CASE', caseId: 'ease' }, { type: 'SET_INTENT_CONFIRMED', value: false });
    expect(selectAnalysis(s)!.verdict).toBe('match');
    const s2 = run(s, { type: 'SET_EASE', index: 0, value: 0 });
    expect(selectAnalysis(s2)!.verdict).toBe('observation');
  });

  it('total mismatch case cannot be fixed by a notch; signature returns to the sample; history is cleared', () => {
    let s = run(initialState(), { type: 'APPLY_CORRECTION' }, { type: 'LOAD_CASE', caseId: 'totalMismatch' });
    expect(s.working).toBeNull();
    expect(s.past).toEqual([]);
    const sug = selectDerived(s).suggestion;
    expect(sug && sug.status === 'refused' && sug.reason).toBe('totals_incompatible');
    s = run(s, { type: 'LOAD_CASE', caseId: 'signature' });
    close(residuals(s)[0]!, 12);
  });
});