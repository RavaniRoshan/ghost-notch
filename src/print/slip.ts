import { formatMm, pathLength } from '../geometry';
import type { IntervalInput } from '../geometry';
import { movingPiece, selectInput } from '../state';
import type { AppState } from '../state';
import { SLIP } from '../shared';
import { DRAW_MAX_H, DRAW_W, buildDrawing } from './drawing';
import type { Drawing, MarkSpec, RefSpec } from './drawing';

export interface MarkChange {
  /** Index into the walk-order interior marks of the moving piece. */
  index: number;
  landmark: string;
  oldD: number;
  newD: number;
  /** newD - oldD in the walk frame. Negative = toward the start landmark. */
  delta: number;
  mm: number;
  /** Landmark the mark moves toward, lower case ("center back"). */
  toward: string;
  /** "12.0 mm toward center back" */
  movement: string;
}

export type SlipMode = 'full' | 'patch' | 'transfer';

export type SlipPlan =
  | { kind: 'unavailable'; message: string }
  | { kind: 'none'; message: string; hint: string }
  | {
      kind: 'slip';
      piece: string;
      reference: string;
      start: string;
      end: string;
      length: number;
      estimate: boolean;
      observation: boolean;
      changes: MarkChange[];
      mode: SlipMode;
      drawing: Drawing | null;
      /** Why the drawing is not a full-line or patch print. Null when it printed. */
      limit: string | null;
      /** Measured transfer instruction, always given (it is the fallback and the cross-check). */
      transfer: string[];
    };

const EPS = 1e-9;

export const NO_CORRECTION_HINT =
  'Open the workbench, press "Preview correction", then "Apply correction" (or type a new mark position), and come back here.';

/** Everything the slip shows, derived from the state's original and applied working copy. Nothing is stored. */
export function planSlip(s: AppState): SlipPlan {
  const cur = selectInput(s);
  if (!cur.ok) return { kind: 'unavailable', message: cur.error.message };
  const orig = selectInput(s, true);
  if (!orig.ok) return { kind: 'unavailable', message: orig.error.message };
  const cv = cur.value;
  const ov = orig.value;
  const start = cv.landmarks[0] ?? 'start';
  const end = cv.landmarks[cv.landmarks.length - 1] ?? 'end';

  const changes: MarkChange[] = [];
  cv.moving.notches.forEach((newD, i) => {
    const oldD = ov.moving.notches[i];
    if (oldD === undefined || Math.abs(newD - oldD) <= EPS) return;
    const delta = newD - oldD;
    const toward = (delta < 0 ? start : end).toLowerCase();
    changes.push({
      index: i,
      landmark: cv.landmarks[i + 1] ?? `mark ${i + 1}`,
      oldD,
      newD,
      delta,
      mm: Math.abs(delta),
      toward,
      movement: `${formatMm(Math.abs(delta))} toward ${toward}`,
    });
  });
  if (changes.length === 0) {
    return {
      kind: 'none',
      message: 'No correction has been applied yet, so there is no slip to print.',
      hint: NO_CORRECTION_HINT,
    };
  }

  const mp = movingPiece(s);
  const L = pathLength(cv.moving.path);
  const transfer = transferLines(cv, changes, start, end, L);
  const place = pickReferences(cv, changes, mp.endsIdentifiable, start, end, L);

  let mode: SlipMode = 'transfer';
  let drawing: Drawing | null = null;
  let limit: string | null = null;
  const marks: MarkSpec[] = changes.flatMap((c, k) => [
    {
      kind: 'old' as const,
      d: c.oldD,
      lines: ['OLD mark', formatMm(c.oldD)],
      side: 1 as const,
      testid: k === 0 ? 'slip-old-mark' : `slip-old-mark-${k + 1}`,
    },
    {
      kind: 'new' as const,
      d: c.newD,
      lines: ['NEW mark', formatMm(c.newD)],
      side: -1 as const,
      testid: k === 0 ? 'slip-new-mark' : `slip-new-mark-${k + 1}`,
    },
  ]);
  const walkText = `Walk direction: ${start} to ${end} (follow the chevron on the line). Distances run from ${start}.`;

  const tryRefs = (a: PlacedRef, b: PlacedRef) => {
    const refs: RefSpec[] = [
      { d: a.d, lines: ['Reg 1', a.label], testid: 'slip-registration-1' },
      { d: b.d, lines: ['Reg 2', b.label], testid: 'slip-registration-2' },
    ];
    const first = changes[0]!;
    return buildDrawing({
      path: cv.moving.path,
      d0: a.d,
      d1: b.d,
      refs,
      marks,
      move: { from: first.oldD, to: first.newD },
      walkText,
    });
  };

  if (place.ends) {
    const r = tryRefs(place.ends[0], place.ends[1]);
    if (r.fits) {
      mode = 'full';
      drawing = r.drawing;
    } else {
      limit = limitFits(mp.name, place.ends, r.needW, r.needH, true);
    }
  }
  if (!drawing && place.near && !(place.ends && sameRefs(place.near, place.ends))) {
    const r = tryRefs(place.near[0], place.near[1]);
    if (r.fits) {
      mode = 'patch';
      drawing = r.drawing;
      limit = null;
    } else {
      limit = limitFits(mp.name, place.near, r.needW, r.needH, false);
    }
  }
  if (!drawing && !limit) limit = limitNoRefs(mp.name, start, end, mp.endsIdentifiable);

  return {
    kind: 'slip',
    piece: cv.moving.name,
    reference: cv.reference.name,
    start,
    end,
    length: L,
    estimate: s.pieces.some((p) => p.estimate),
    observation: !s.intentConfirmed,
    changes,
    mode,
    drawing,
    limit,
    transfer,
  };
}

interface PlacedRef {
  d: number;
  label: string;
}

function sameRefs(a: [PlacedRef, PlacedRef], b: [PlacedRef, PlacedRef]): boolean {
  return a[0].d === b[0].d && a[1].d === b[1].d;
}

/**
 * Registration references are marks that exist on the original paper and do not move: the two ends of the
 * stitching line (when the maker said they can be found) and interior marks the correction leaves alone.
 * `ends` is preferred; `near` is the closest pair that brackets every moved mark.
 */
function pickReferences(
  cv: IntervalInput,
  changes: MarkChange[],
  endsIdentifiable: boolean,
  start: string,
  end: string,
  L: number,
): { ends: [PlacedRef, PlacedRef] | null; near: [PlacedRef, PlacedRef] | null } {
  const moved = new Set(changes.map((c) => c.index));
  const cands: PlacedRef[] = [];
  if (endsIdentifiable) cands.push({ d: 0, label: `${start} end of line` });
  cv.moving.notches.forEach((d, i) => {
    if (!moved.has(i)) cands.push({ d, label: `${cv.landmarks[i + 1] ?? 'mark'} mark (unmoved)` });
  });
  if (endsIdentifiable) cands.push({ d: L, label: `${end} end of line` });
  cands.sort((a, b) => a.d - b.d);
  const lo = Math.min(...changes.flatMap((c) => [c.oldD, c.newD]));
  const hi = Math.max(...changes.flatMap((c) => [c.oldD, c.newD]));
  const below = [...cands].reverse().find((c) => c.d < lo - 1);
  const above = cands.find((c) => c.d > hi + 1);
  const first = cands[0];
  const last = cands[cands.length - 1];
  const ends: [PlacedRef, PlacedRef] | null =
    endsIdentifiable && first && last && first.d === 0 && last.d === L ? [first, last] : null;
  return { ends, near: below && above ? [below, above] : null };
}

function limitFits(piece: string, refs: [PlacedRef, PlacedRef], needW: number, needH: number, ends: boolean): string {
  const span = refs[1].d - refs[0].d;
  return (
    `Printing limit: the ${ends ? 'two ends of the stitching line' : 'nearest two references'} on ${piece} ` +
    `(${refs[0].label} and ${refs[1].label}) are ${formatMm(span)} apart along the line. At actual size the drawing needs ` +
    `${Math.ceil(needW)} x ${Math.ceil(needH)} mm, but the slip has ${SLIP.safeWidthMm} mm across and ${DRAW_MAX_H} mm down for it. ` +
    `Ghost Notch never shrinks the drawing, so use the measured transfer instruction below.`
  );
}

function limitNoRefs(piece: string, start: string, end: string, endsIdentifiable: boolean): string {
  return (
    `Printing limit: ${piece} has no two references that exist on the original paper and stay still. ` +
    (endsIdentifiable
      ? `Its ends (${start}, ${end}) are marked, but no unmoved mark sits on both sides of the repair.`
      : `You said its ends cannot be found on the paper pattern, and no unmoved mark sits on both sides of the repair.`) +
    ` A drawing without them could not be placed on the paper, so use the measured transfer instruction below.`
  );
}

function transferLines(cv: IntervalInput, changes: MarkChange[], start: string, end: string, L: number): string[] {
  return changes.flatMap((c) => [
    `On ${cv.moving.name}, lay a flexible tape along the stitching line and start it at ${start}. ` +
      `The old ${c.landmark} mark is ${formatMm(c.oldD)} from ${start}. ` +
      `Put the new ${c.landmark} mark ${formatMm(c.newD)} from ${start}, which is ${formatMm(c.mm)} ${c.delta < 0 ? 'closer to' : 'farther from'} ${start}.`,
    `Cross-check from the other end: the new mark is ${formatMm(L - c.newD)} from ${end}.`,
  ]);
}

export { DRAW_W };
