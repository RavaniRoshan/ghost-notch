import { calibrate, pathLength, project, pxToMm } from '../geometry';
import type { Pt } from '../geometry/types';
import { resolvePath } from '../state';
import type { PieceInput, ScaleInput } from '../state';
import { inImage } from './coords';

/** Pure import logic: validation, scale, trace edits, notch projection, readiness. No React, no DOM. */

export type ProblemCode =
  | 'unsupported_file'
  | 'unreadable_image'
  | 'no_image'
  | 'missing_scale'
  | 'invalid_distance'
  | 'scale_points'
  | 'zero_length_segment'
  | 'out_of_bounds'
  | 'insufficient_points'
  | 'projection_too_far'
  | 'notch_at_end'
  | 'no_notch'
  | 'notch_removed'
  | 'start_unconfirmed'
  | 'not_ready';

/** What went wrong and how to recover. Both parts are always shown. */
export interface Problem {
  code: ProblemCode;
  message: string;
  hint: string;
}

export type Res<T> = { ok: true; value: T } | { ok: false; problem: Problem };

const bad = (code: ProblemCode, message: string, hint: string): { ok: false; problem: Problem } => ({ ok: false, problem: { code, message, hint } });

/** A notch more than this far (mm) from the traced line is refused, not snapped. */
export const NOTCH_MAX_DISTANCE_MM = 3;

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg'] as const;

export function checkFile(f: { name: string; type: string }): Problem | null {
  const ext = /\.([a-z0-9]+)$/i.exec(f.name)?.[1]?.toLowerCase() ?? '';
  const okByType = f.type ? (ACCEPTED_TYPES as readonly string[]).includes(f.type) : ['png', 'jpg', 'jpeg'].includes(ext);
  if (okByType) return null;
  return {
    code: 'unsupported_file',
    message: `"${f.name}" is not a JPG or PNG image${f.type ? ` (it is ${f.type})` : ''}.`,
    hint: 'Choose a .jpg or .png flat scan or digital crop of the piece. PDFs, GIFs and WebP files are not supported.',
  };
}

/** Everything the maker enters before the scale is usable. Points are stable image px. */
export interface Draft {
  url: string | null;
  scaleA: Pt | null;
  scaleB: Pt | null;
  mmText: string;
  /** Where the maker put the notch (image px). The stored notch is its projection onto the trace. */
  notchRaw: Pt | null;
}

export const emptyDraft = (): Draft => ({ url: null, scaleA: null, scaleB: null, mmText: '', notchRaw: null });

export function deriveScale(d: Draft): Res<ScaleInput> {
  const need = 'Choose "Set scale", click two points of a known distance (a ruler or printed scale bar), then type that distance.';
  if (!d.scaleA || !d.scaleB) return bad('missing_scale', 'The scale is not set: two scale points are needed.', need);
  if (d.mmText.trim() === '') return bad('missing_scale', 'The scale is not set: enter the known distance between the two scale points.', need);
  const knownMm = Number(d.mmText);
  const cal = calibrate(d.scaleA, d.scaleB, knownMm);
  if (!cal.ok) {
    const code: ProblemCode = cal.error.code === 'invalid_distance' ? 'invalid_distance' : 'scale_points';
    return bad(code, cal.error.message, code === 'invalid_distance' ? 'Type the real distance in millimetres, above 0.' : 'Move the two scale points further apart (the ends of a ruler work well).');
  }
  return { ok: true, value: { a: d.scaleA, b: d.scaleB, knownMm } };
}

function checkPoint(p: Pt, img: PieceInput['image']): Problem | null {
  if (!img) return { code: 'no_image', message: 'There is no image yet.', hint: 'Choose a JPG or PNG for this piece first.' };
  if (inImage(p, img)) return null;
  return {
    code: 'out_of_bounds',
    message: 'That point is outside the image.',
    hint: `Click or nudge inside the picture (0 to ${img.widthPx} px across, 0 to ${img.heightPx} px down).`,
  };
}

const zeroSeg = (i: number): Problem => ({
  code: 'zero_length_segment',
  message: `Trace points ${i} and ${i + 1} would be at the same spot.`,
  hint: 'Move the point a little away from its neighbour, or undo the last point.',
});

export function addTracePoint(piece: PieceInput, p: Pt): Res<Pt[]> {
  const pr = checkPoint(p, piece.image);
  if (pr) return { ok: false, problem: pr };
  const last = piece.tracePx[piece.tracePx.length - 1];
  if (last && last.x === p.x && last.y === p.y) return { ok: false, problem: zeroSeg(piece.tracePx.length) };
  return { ok: true, value: [...piece.tracePx, p] };
}

export function moveTracePoint(piece: PieceInput, index: number, p: Pt): Res<Pt[]> {
  const pr = checkPoint(p, piece.image);
  if (pr) return { ok: false, problem: pr };
  const t = piece.tracePx;
  const same = (q: Pt | undefined) => !!q && q.x === p.x && q.y === p.y;
  if (same(t[index - 1])) return { ok: false, problem: zeroSeg(index) };
  if (same(t[index + 1])) return { ok: false, problem: zeroSeg(index + 1) };
  const out = t.slice();
  out[index] = p;
  return { ok: true, value: out };
}

export function setScalePoint(piece: PieceInput, p: Pt): Res<Pt> {
  const pr = checkPoint(p, piece.image);
  return pr ? { ok: false, problem: pr } : { ok: true, value: p };
}

/** Project the maker's notch point onto the trace. `d` is mm along the STORED trace (geometry does the maths). */
export function computeNotch(piece: PieceInput, raw: Pt): Res<{ d: number; markerPx: Pt }> {
  const path = resolvePath(piece);
  if (!path.ok) return pathProblem(piece, path.error.code, path.error.message);
  const cal = calibrate(piece.scale!.a, piece.scale!.b, piece.scale!.knownMm);
  if (!cal.ok) return bad('scale_points', cal.error.message, 'Fix the scale points first.');
  const r = project(path.value, pxToMm(cal.value, raw), { maxDistance: NOTCH_MAX_DISTANCE_MM });
  if (!r.ok) {
    return bad(
      'projection_too_far',
      r.reason === 'too_far' ? `That spot is ${r.distance.toFixed(1)} mm from the traced line. A notch must sit on the line (within ${NOTCH_MAX_DISTANCE_MM} mm).` : 'That spot cannot be placed on the line.',
      'Click closer to the traced line, or extend the trace to reach the notch.',
    );
  }
  const end = pointEnds(path.value, r.s);
  if (end) {
    return bad('notch_at_end', 'That spot is at an end of the line, not inside it.', 'A matching notch is an internal mark. Click a point between the two ends of the traced line.');
  }
  // Display only: mm back to image px for the marker.
  return { ok: true, value: { d: r.s, markerPx: { x: r.point.x / cal.value.mmPerPx, y: r.point.y / cal.value.mmPerPx } } };
}

/** s is within float noise of either end of the path. */
function pointEnds(path: Parameters<typeof pathLength>[0], s: number): boolean {
  return s <= 1e-9 || s >= pathLength(path) - 1e-9;
}

function pathProblem(piece: PieceInput, code: string, message: string): { ok: false; problem: Problem } {
  if (code === 'missing_scale') return bad('missing_scale', `The scale for ${piece.name} is not set.`, 'Set two scale points and their known distance before placing a notch.');
  if (code === 'insufficient_points') return bad('insufficient_points', `${piece.name} needs more trace points (${piece.tracePx.length} so far).`, 'Choose "Trace line" and click at least 2 points along the stitching line (more for a curve).');
  if (code === 'zero_length_segment') return bad('zero_length_segment', message, 'Undo the last point or move it away from its neighbour.');
  return bad('scale_points', message, 'Check the scale points and the trace.');
}

/**
 * Rebuild a piece after an edit. Scale is derived from the draft; the notch is re-projected onto the new trace
 * so no stale distance survives. Returns a notice when a notch had to be removed.
 */
export function rebuildPiece(piece: PieceInput, draft: Draft, patch: Partial<PieceInput>): { piece: PieceInput; draft: Draft; notice: Problem | null } {
  const sc = deriveScale(draft);
  let next: PieceInput = { ...piece, ...patch, scale: sc.ok ? sc.value : null, notches: [] };
  let d = draft;
  let notice: Problem | null = null;
  if (draft.notchRaw && next.image) {
    const n = sc.ok ? computeNotch(next, draft.notchRaw) : null;
    if (n && n.ok) next = { ...next, notches: [n.value.d] };
    else if (n && n.problem.code !== 'insufficient_points') {
      d = { ...draft, notchRaw: null };
      notice = { code: 'notch_removed', message: 'The notch no longer lies on the traced line, so it was removed.', hint: 'Place the notch again with "Place internal notch".' };
    }
  }
  return { piece: next, draft: d, notice };
}

/** Everything still missing before the pair can go to the workbench, in the order a maker fixes it. */
export function readiness(pieces: PieceInput[], drafts: Draft[], startConfirmed: boolean): Problem[] {
  const out: Problem[] = [];
  pieces.forEach((p, i) => {
    if (!p.image) {
      out.push({ code: 'no_image', message: `${p.name} has no image.`, hint: 'Choose a JPG or PNG for it.' });
      return;
    }
    const sc = deriveScale(drafts[i]!);
    if (!sc.ok) out.push({ ...sc.problem, message: `${p.name}: ${sc.problem.message}` });
    const path = resolvePath(p);
    if (sc.ok && !path.ok) out.push({ ...pathProblem(p, path.error.code, path.error.message).problem });
    if (p.notches.length !== 1) out.push({ code: 'no_notch', message: `${p.name} has no internal notch yet.`, hint: 'Choose "Place internal notch" and click the matching mark on the traced line.' });
  });
  if (out.length === 0 && !startConfirmed) {
    out.push({ code: 'start_unconfirmed', message: 'Confirm that both pieces start at the same landmark.', hint: 'Tick "Both pieces start at the same landmark" once "Start of line is at" is right for each piece.' });
  }
  return out;
}
