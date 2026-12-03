import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { blankImportedPiece, initialState, reducer, selectDerived } from '../state';
import type { AppState, PieceInput } from '../state';
import type { Pt } from '../geometry/types';
import { addTracePoint, checkFile, computeNotch, deriveScale, emptyDraft, moveTracePoint, readiness, rebuildPiece, setScalePoint } from './ops';
import type { Draft } from './ops';

// Answer key written by public/samples/make-samples.mjs: ground truth defined in mm, pixels derived from it.
const key = JSON.parse(readFileSync(new URL('../../public/samples/sample-pair.json', import.meta.url), 'utf8'));
const TOL_MM: number = key.tolerance.residualToleranceMm;

type K = (typeof key.pieces)['a'];
const pt = (a: number[]): Pt => ({ x: a[0]!, y: a[1]! });

interface Built { piece: PieceInput; draft: Draft }

/** Build an imported piece through the same functions the screen uses. `jitter` shifts every clicked point in image px. */
function build(id: string, k: K, opts: { jitter?: (i: number) => Pt; reverseTrace?: boolean; startsAt?: 'first' | 'last' } = {}): Built {
  const j = opts.jitter ?? (() => ({ x: 0, y: 0 }));
  const add = (p: Pt, i: number): Pt => ({ x: p.x + j(i).x, y: p.y + j(i).y });
  const [w, h] = k.imageSizePx as number[];
  let draft: Draft = { ...emptyDraft(), url: 'blob:x', scaleA: add(pt(k.scalePx.a), 0), scaleB: add(pt(k.scalePx.b), 1), mmText: String(k.scalePx.knownMm) };
  const order: number[][] = opts.reverseTrace ? (k.tracePx as number[][]).slice().reverse() : k.tracePx;
  const tracePx = order.map((p, i) => add(pt(p), i + 2));
  let piece = blankImportedPiece(id, id);
  const first = rebuildPiece(piece, draft, { image: { name: k.file, widthPx: w!, heightPx: h! }, tracePx, startsAt: opts.startsAt ?? k.startsAt });
  piece = first.piece;
  draft = { ...draft, notchRaw: add(pt(k.notchPx), 9) };
  const second = rebuildPiece(piece, draft, {});
  return { piece: second.piece, draft: second.draft };
}

function pair(a: Built, b: Built): AppState {
  let s = reducer(initialState(), { type: 'START_IMPORT' });
  s = reducer(s, { type: 'SET_PIECE', piece: { ...a.piece, id: 'piece-a', name: 'Reference piece' } });
  s = reducer(s, { type: 'SET_PIECE', piece: { ...b.piece, id: 'piece-b', name: 'Second piece' } });
  return s;
}

const exp = key.expected;

describe('sample pair through the reducer', () => {
  it('exact clicks give the answer key residuals (reference A, moving B traced with the start at its last point)', () => {
    const s = pair(build('piece-a', key.pieces.a), build('piece-b', key.pieces.b));
    const d = selectDerived(s);
    expect(d.analysis).not.toBeNull();
    const rows = d.analysis!.rows;
    expect(rows.map((r) => r.residual)[0]).toBeCloseTo(exp.residualsMm[0], 6);
    expect(rows.map((r) => r.residual)[1]).toBeCloseTo(exp.residualsMm[1], 6);
    expect(rows[1]!.cumOffset).toBeCloseTo(0, 6);
    expect(d.analysis!.totals.residual).toBeCloseTo(exp.totalResidualMm, 6);
    // Stored distance is from the first traced point; for startsAt 'last' it is total - notch.
    expect(s.pieces[1].notches[0]).toBeCloseTo(key.pieces.b.truth.notchFromFirstTracedPointMm, 6);
  });

  it('intent stays unconfirmed: observation, correction refused until the maker confirms', () => {
    const s = pair(build('piece-a', key.pieces.a), build('piece-b', key.pieces.b));
    expect(s.intentConfirmed).toBe(false);
    expect(s.pieces.every((p) => p.estimate && p.source === 'imported')).toBe(true);
    const d = selectDerived(s);
    expect(d.analysis!.verdict).toBe('observation');
    expect(d.suggestion!.status).toBe('refused');
    const c = reducer(s, { type: 'SET_INTENT_CONFIRMED', value: true });
    const sug = selectDerived(c).suggestion!;
    expect(sug.status).toBe('suggested');
    if (sug.status === 'suggested') expect(sug.delta).toBeCloseTo(exp.suggestionDeltaMm, 6);
  });

  it(`clicks off by about 1 px everywhere stay within ${TOL_MM} mm of the key`, () => {
    // Deterministic wobble: a different 1 px offset for each point, in both pieces and both scale ends.
    const wob = (i: number): Pt => ({ x: [1, -1, 0.7, -0.7][i % 4]!, y: [-1, 0.5, 1, -0.5][i % 4]! });
    const s = pair(build('piece-a', key.pieces.a, { jitter: wob }), build('piece-b', key.pieces.b, { jitter: (i) => wob(i + 1) }));
    const rows = selectDerived(s).analysis!.rows;
    const err = Math.max(Math.abs(rows[0]!.residual - exp.residualsMm[0]), Math.abs(rows[1]!.residual - exp.residualsMm[1]));
    expect(err).toBeLessThanOrEqual(TOL_MM);
  });

  it('reversed trace with SET_STARTS_AT last matches tracing start to end with startsAt first', () => {
    const a = build('piece-a', key.pieces.a);
    // B traced start-to-end (reverse of the left-to-right clicks): start is the first point.
    const startFirst = pair(a, build('piece-b', key.pieces.b, { reverseTrace: true, startsAt: 'first' }));
    // B traced left-to-right with the start at the last point, set through the action.
    let viaAction = pair(a, build('piece-b', key.pieces.b, { startsAt: 'first' }));
    viaAction = reducer(viaAction, { type: 'SET_STARTS_AT', pieceId: 'piece-b', startsAt: 'last' });
    const r1 = selectDerived(startFirst).analysis!.rows;
    const r2 = selectDerived(viaAction).analysis!.rows;
    expect(r1[0]!.residual).toBeCloseTo(exp.residualsMm[0], 6);
    expect(r2[0]!.residual).toBeCloseTo(exp.residualsMm[0], 6);
    expect(r2[1]!.residual).toBeCloseTo(r1[1]!.residual, 6);
    expect(viaAction.pieces[1].startsAt).toBe('last');
    // Wrongly saying 'first' for the left-to-right trace gives different intervals: the direction matters.
    const wrong = pair(a, build('piece-b', key.pieces.b, { startsAt: 'first' }));
    expect(Math.abs(selectDerived(wrong).analysis!.rows[0]!.residual - exp.residualsMm[0])).toBeGreaterThan(5);
  });

  it('calibrating the same sample at two resolutions agrees (A at 5 px/mm vs B at 8 px/mm both read 100 mm)', () => {
    const a = deriveScale(build('piece-a', key.pieces.a).draft);
    const b = deriveScale(build('piece-b', key.pieces.b).draft);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      const pxA = Math.hypot(a.value.b.x - a.value.a.x, a.value.b.y - a.value.a.y);
      const pxB = Math.hypot(b.value.b.x - b.value.a.x, b.value.b.y - b.value.a.y);
      expect(pxA / 100).toBeCloseTo(5, 6);
      expect(pxB / 100).toBeCloseTo(8, 6);
    }
  });
});

describe('recoverable errors', () => {
  const ok = build('piece-a', key.pieces.a);
  const blank = (): PieceInput => ({ ...blankImportedPiece('piece-a', 'Reference piece'), image: { name: 'x.png', widthPx: 100, heightPx: 80 } });

  it('unsupported file type names the file and the way out', () => {
    for (const f of [{ name: 'p.pdf', type: 'application/pdf' }, { name: 'p.gif', type: 'image/gif' }, { name: 'p.png', type: 'text/plain' }, { name: 'p.webp', type: '' }]) {
      const p = checkFile(f);
      expect(p?.code).toBe('unsupported_file');
      expect(p?.hint).toMatch(/jpg or \.png/i);
    }
    expect(checkFile({ name: 'a.PNG', type: 'image/png' })).toBeNull();
    expect(checkFile({ name: 'a.jpeg', type: 'image/jpeg' })).toBeNull();
    expect(checkFile({ name: 'a.jpg', type: '' })).toBeNull();
  });

  it('missing scale: derive fails, and placing a notch says to set the scale', () => {
    expect(deriveScale(emptyDraft())).toMatchObject({ ok: false, problem: { code: 'missing_scale' } });
    expect(deriveScale({ ...emptyDraft(), scaleA: { x: 0, y: 0 }, scaleB: { x: 50, y: 0 } })).toMatchObject({ ok: false, problem: { code: 'missing_scale' } });
    const noScale: PieceInput = { ...ok.piece, scale: null };
    const r = computeNotch(noScale, pt(key.pieces.a.notchPx));
    expect(r).toMatchObject({ ok: false, problem: { code: 'missing_scale' } });
    const need = readiness([noScale, ok.piece], [{ ...ok.draft, mmText: '' }, ok.draft], true);
    expect(need[0]!.code).toBe('missing_scale');
  });

  it('bad scale values: zero distance, negative, points too close or equal', () => {
    const d = { ...emptyDraft(), scaleA: { x: 0, y: 0 }, scaleB: { x: 200, y: 0 } };
    expect(deriveScale({ ...d, mmText: '0' })).toMatchObject({ ok: false, problem: { code: 'invalid_distance' } });
    expect(deriveScale({ ...d, mmText: '-5' })).toMatchObject({ ok: false, problem: { code: 'invalid_distance' } });
    expect(deriveScale({ ...d, mmText: 'abc' })).toMatchObject({ ok: false, problem: { code: 'invalid_distance' } });
    expect(deriveScale({ ...d, scaleB: { x: 3, y: 0 }, mmText: '100' })).toMatchObject({ ok: false, problem: { code: 'scale_points' } });
    expect(deriveScale({ ...d, scaleB: { x: 0, y: 0 }, mmText: '100' })).toMatchObject({ ok: false, problem: { code: 'scale_points' } });
  });

  it('zero-length segment: repeating a point or nudging onto a neighbour is refused and changes nothing', () => {
    const p = { ...blank(), tracePx: [{ x: 10, y: 10 }, { x: 40, y: 10 }] };
    expect(addTracePoint(p, { x: 40, y: 10 })).toMatchObject({ ok: false, problem: { code: 'zero_length_segment' } });
    expect(addTracePoint(p, { x: 41, y: 10 }).ok).toBe(true);
    expect(moveTracePoint(p, 0, { x: 40, y: 10 })).toMatchObject({ ok: false, problem: { code: 'zero_length_segment' } });
    expect(moveTracePoint(p, 1, { x: 10, y: 10 })).toMatchObject({ ok: false, problem: { code: 'zero_length_segment' } });
    expect(p.tracePx).toHaveLength(2);
  });

  it('out-of-bounds point: trace, scale and nudge all refuse it with the allowed range', () => {
    const p = blank();
    for (const q of [{ x: -1, y: 5 }, { x: 101, y: 5 }, { x: 5, y: 81 }, { x: NaN, y: 1 }]) {
      expect(addTracePoint(p, q)).toMatchObject({ ok: false, problem: { code: 'out_of_bounds' } });
      expect(setScalePoint(p, q)).toMatchObject({ ok: false, problem: { code: 'out_of_bounds' } });
    }
    expect(moveTracePoint({ ...p, tracePx: [{ x: 1, y: 1 }, { x: 5, y: 5 }] }, 0, { x: -1, y: 1 })).toMatchObject({ ok: false, problem: { code: 'out_of_bounds' } });
    const r = addTracePoint(p, { x: 101, y: 5 });
    if (!r.ok) expect(r.problem.hint).toContain('100');
    expect(addTracePoint(p, { x: 100, y: 80 }).ok).toBe(true);
  });

  it('insufficient trace points: a notch cannot be placed and the workbench stays closed', () => {
    const one = rebuildPiece(blank(), { ...ok.draft, notchRaw: null }, { tracePx: [{ x: 10, y: 10 }] }).piece;
    const r = computeNotch(one, { x: 10, y: 10 });
    expect(r).toMatchObject({ ok: false, problem: { code: 'insufficient_points' } });
    const need = readiness([one, ok.piece], [ok.draft, ok.draft], true);
    expect(need.some((n) => n.code === 'insufficient_points')).toBe(true);
  });

  it('projection too far: a notch 40 mm off the line is refused, not snapped', () => {
    const [x, y] = key.pieces.a.notchPx as number[];
    const r = computeNotch(ok.piece, { x: x!, y: y! + 40 * key.pieces.a.pxPerMm });
    expect(r).toMatchObject({ ok: false, problem: { code: 'projection_too_far' } });
    expect(computeNotch(ok.piece, { x: x!, y: y! + 2 }).ok).toBe(true);
  });

  it('a notch on an end of the line is not internal', () => {
    const [x, y] = key.pieces.a.tracePx[0] as number[];
    expect(computeNotch(ok.piece, { x: x!, y: y! })).toMatchObject({ ok: false, problem: { code: 'notch_at_end' } });
  });

  it('shortening the trace so the notch falls off the line removes the notch with a notice', () => {
    const short = rebuildPiece(ok.piece, ok.draft, { tracePx: ok.piece.tracePx.slice(0, 2) });
    expect(short.piece.notches).toEqual([]);
    expect(short.notice?.code).toBe('notch_removed');
    expect(short.draft.notchRaw).toBeNull();
  });

  it('readiness asks for the start confirmation last, and passes when everything is set', () => {
    const b = build('piece-b', key.pieces.b);
    expect(readiness([ok.piece, b.piece], [ok.draft, b.draft], false).map((p) => p.code)).toEqual(['start_unconfirmed']);
    expect(readiness([ok.piece, b.piece], [ok.draft, b.draft], true)).toEqual([]);
  });
});
