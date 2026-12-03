import {
  analyze,
  calibrate,
  pathLength,
  reversePath,
  reverseWalk,
  suggestCorrection,
  traceToPath,
} from '../geometry';
import type { Analysis, AnalyticPath, IntervalInput, OrientedPiece, Suggestion } from '../geometry/types';
import type { AppState, PieceInput } from './types';

export interface StateProblem {
  code: string;
  message: string;
}

export type Resolved<T> = { ok: true; value: T } | { ok: false; error: StateProblem };

const pathCache = new WeakMap<PieceInput, Resolved<AnalyticPath>>();

/** The piece's stitching line in mm, from exact geometry (samples) or from trace + scale (imports). */
export function resolvePath(piece: PieceInput): Resolved<AnalyticPath> {
  const hit = pathCache.get(piece);
  if (hit) return hit;
  let r: Resolved<AnalyticPath>;
  if (piece.analytic) r = { ok: true, value: piece.analytic };
  else if (!piece.scale) r = { ok: false, error: { code: 'missing_scale', message: `Set the scale for ${piece.name}: mark two points and enter their distance in mm.` } };
  else {
    const cal = calibrate(piece.scale.a, piece.scale.b, piece.scale.knownMm);
    if (!cal.ok) r = { ok: false, error: cal.error };
    else {
      const t = traceToPath(piece.tracePx, cal.value);
      r = t.ok ? { ok: true, value: t.value } : { ok: false, error: t.error };
    }
  }
  pathCache.set(piece, r);
  return r;
}

export function referencePiece(s: AppState): PieceInput {
  return s.pieces.find((p) => p.id === s.referenceId) ?? s.pieces[0];
}

export function movingPiece(s: AppState): PieceInput {
  const ref = referencePiece(s);
  return s.pieces[0] === ref ? s.pieces[1] : s.pieces[0];
}

/** Notches of the moving piece in stored-trace distances: working copy if any, else the original. */
export function movingNotches(s: AppState, original = false): number[] {
  return !original && s.working ? s.working : movingPiece(s).notches;
}

function orient(piece: PieceInput, notches: number[], path: AnalyticPath): OrientedPiece {
  const length = pathLength(path);
  const last = piece.startsAt === 'last';
  return {
    name: piece.name,
    path: last ? reversePath(path) : path,
    length,
    notches: last ? notches.map((d) => length - d) : notches.slice(),
  };
}

/** Walk-order analysis input. `original` ignores the working copy. */
export function selectInput(s: AppState, original = false): Resolved<IntervalInput> {
  const ref = referencePiece(s);
  const mov = movingPiece(s);
  const rp = resolvePath(ref);
  if (!rp.ok) return rp;
  const mp = resolvePath(mov);
  if (!mp.ok) return mp;
  const c = s.landmarks.length - 2;
  const mn = movingNotches(s, original);
  if (ref.notches.length !== c || mn.length !== c) {
    return { ok: false, error: { code: 'notches_missing', message: `Place ${c} matching notch${c === 1 ? '' : 'es'} on each piece.` } };
  }
  const canonical: IntervalInput = {
    reference: orient(ref, ref.notches, rp.value),
    moving: orient(mov, mn, mp.value),
    landmarks: s.landmarks.slice(),
    ease: s.ease.slice(),
    tolerance: s.tolerance,
    intentConfirmed: s.intentConfirmed,
  };
  for (const p of [canonical.reference, canonical.moving]) {
    let prev = 0;
    for (const d of p.notches) {
      if (!(d > prev)) return { ok: false, error: { code: 'notches_out_of_order', message: `Notches on ${p.name} must run in order along the line, away from the start landmark.` } };
      prev = d;
    }
    if (!(p.length > prev)) return { ok: false, error: { code: 'notches_out_of_order', message: `A notch on ${p.name} is beyond the end of its line.` } };
  }
  return { ok: true, value: s.walkReversed ? reverseWalk(canonical) : canonical };
}

export interface Derived {
  input: Resolved<IntervalInput>;
  original: Resolved<IntervalInput>;
  analysis: Analysis | null;
  originalAnalysis: Analysis | null;
  suggestion: Suggestion | null;
}

const derivedCache = new WeakMap<AppState, Derived>();

/** Everything derived from state. Nothing is stored: results can never be stale. */
export function selectDerived(s: AppState): Derived {
  let d = derivedCache.get(s);
  if (!d) {
    const input = selectInput(s);
    const original = s.working ? selectInput(s, true) : input;
    const analysis = input.ok ? analyze(input.value) : null;
    d = {
      input,
      original,
      analysis,
      originalAnalysis: original.ok ? (original === input ? analysis : analyze(original.value)) : null,
      suggestion: input.ok ? suggestCorrection(input.value) : null,
    };
    derivedCache.set(s, d);
  }
  return d;
}

export const selectAnalysis = (s: AppState): Analysis | null => selectDerived(s).analysis;
export const selectOriginalAnalysis = (s: AppState): Analysis | null => selectDerived(s).originalAnalysis;
export const selectSuggestion = (s: AppState): Suggestion | null => selectDerived(s).suggestion;
export const canUndo = (s: AppState): boolean => s.past.length > 0;
export const canRedo = (s: AppState): boolean => s.future.length > 0;
/** True when the working copy differs from the original. */
export const isModified = (s: AppState): boolean => s.working !== null;

/**
 * Map a walk-order moving notch (index, walk distance) to the stored-trace notch array index and distance.
 * Returns null when the piece cannot be resolved.
 */
export function walkToStored(s: AppState, walkIndex: number, walkD: number): { index: number; d: number } | null {
  const mov = movingPiece(s);
  const p = resolvePath(mov);
  if (!p.ok) return null;
  const L = pathLength(p.value);
  const c = s.landmarks.length - 2;
  const canonIndex = s.walkReversed ? c - 1 - walkIndex : walkIndex;
  const canonD = s.walkReversed ? L - walkD : walkD;
  return { index: canonIndex, d: mov.startsAt === 'last' ? L - canonD : canonD };
}
