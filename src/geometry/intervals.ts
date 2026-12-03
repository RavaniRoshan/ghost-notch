import { formatMm } from './format';
import { reversePath } from './path';
import type {
  Analysis,
  FirstMismatch,
  IntervalInput,
  IntervalRow,
  MismatchDescription,
  OrientedPiece,
  Suggestion,
  Totals,
  Verdict,
} from './types';

/** Slack for comparing a residual with the tolerance, so exactly 2.0 mm against a 2 mm tolerance passes. */
export const TOL_EPS = 1e-9;

const neg = (v: number): number => (v === 0 ? 0 : -v);

function bounds(p: OrientedPiece): number[] {
  return [0, ...p.notches, p.length];
}

function validate(input: IntervalInput): void {
  const { reference: r, moving: m, landmarks, ease } = input;
  const n = landmarks.length - 1;
  if (n < 1 || r.notches.length !== n - 1 || m.notches.length !== n - 1 || ease.length !== n) {
    throw new Error(
      `analyze: landmarks (${landmarks.length}), notches (${r.notches.length}/${m.notches.length}) and ease (${ease.length}) disagree`,
    );
  }
  for (const p of [r, m]) {
    const b = bounds(p);
    for (let i = 1; i < b.length; i++) {
      if (!(b[i]! > b[i - 1]!)) throw new Error(`analyze: ${p.name} notches must be strictly ascending inside (0, length)`);
    }
  }
}

/** Compare the pieces interval by interval. residual = moving length - reference length - declared ease. */
export function analyze(input: IntervalInput): Analysis {
  validate(input);
  const rb = bounds(input.reference);
  const mb = bounds(input.moving);
  const tol = input.tolerance + TOL_EPS;
  const rows: IntervalRow[] = [];
  let cumEase = 0;
  for (let i = 0; i < input.landmarks.length - 1; i++) {
    const refLen = rb[i + 1]! - rb[i]!;
    const movLen = mb[i + 1]! - mb[i]!;
    const ease = input.ease[i]!;
    cumEase += ease;
    const residual = movLen - refLen - ease;
    rows.push({
      index: i,
      name: `${input.landmarks[i]}\u2013${input.landmarks[i + 1]}`,
      from: input.landmarks[i]!,
      to: input.landmarks[i + 1]!,
      refLen,
      movLen,
      ease,
      residual,
      cumOffset: mb[i + 1]! - rb[i + 1]! - cumEase,
      withinTolerance: Math.abs(residual) <= tol,
    });
  }
  const totEase = input.ease.reduce((a, b) => a + b, 0);
  const totResidual = input.moving.length - input.reference.length - totEase;
  const totals: Totals = {
    ref: input.reference.length,
    moving: input.moving.length,
    ease: totEase,
    residual: totResidual,
    compatible: Math.abs(totResidual) <= tol,
  };
  let firstMismatch: FirstMismatch | null = null;
  for (let j = 1; j <= rows.length; j++) {
    const row = rows[j - 1]!;
    if (!row.withinTolerance || Math.abs(row.cumOffset) > tol) {
      firstMismatch = {
        landmarkIndex: j,
        landmark: input.landmarks[j]!,
        intervalIndex: j - 1,
        refD: rb[j]!,
        movD: mb[j]!,
        offset: row.cumOffset,
      };
      break;
    }
  }
  const verdict: Verdict = firstMismatch === null ? 'match' : input.intentConfirmed ? 'mismatch' : 'observation';
  return { rows, totals, verdict, firstMismatch };
}

/** Structured and plain-text description of the first mismatch, or null when there is none. */
export function describeMismatch(input: IntervalInput, analysis: Analysis = analyze(input)): MismatchDescription | null {
  const fm = analysis.firstMismatch;
  if (!fm) return null;
  const direction = fm.offset > 0 ? 'late' : 'early';
  const mm = Math.abs(fm.offset);
  const from = input.landmarks[0]!;
  const observation = analysis.verdict === 'observation';
  const text =
    `${observation ? 'Observation (design intent not confirmed): ' : ''}` +
    `On ${input.moving.name}, the ${fm.landmark.toLowerCase()} mark is ${formatMm(mm)} ${direction}, measured from ${from.toLowerCase()}.`;
  return { piece: input.moving.name, mark: fm.landmark, direction, mm, fromEdge: from, observation, text };
}

/** Walk the other way: positions become L - d, intervals and landmarks reverse, ease follows its interval. */
export function reverseWalk(input: IntervalInput): IntervalInput {
  const rev = (p: OrientedPiece): OrientedPiece => ({
    ...p,
    path: reversePath(p.path),
    notches: p.notches.map((d) => p.length - d).reverse(),
  });
  return {
    ...input,
    reference: rev(input.reference),
    moving: rev(input.moving),
    landmarks: input.landmarks.slice().reverse(),
    ease: input.ease.slice().reverse(),
  };
}

/** Make the other piece the reference. Ease is negated (it is stated as moving minus reference), so residuals negate. */
export function swapReference(input: IntervalInput): IntervalInput {
  return { ...input, reference: input.moving, moving: input.reference, ease: input.ease.map(neg) };
}

function withMovingNotch(input: IntervalInput, k: number, d: number): IntervalInput {
  const notches = input.moving.notches.slice();
  notches[k - 1] = d;
  return { ...input, moving: { ...input.moving, notches } };
}

/**
 * Suggest moving one moving-piece notch so every interval residual is within tolerance.
 * delta is signed in the walk direction. Refuses (with what still differs) when intent is unconfirmed,
 * totals are incompatible (|total residual| > tolerance), the moved mark would leave its neighbours
 * (out_of_trace), or no single notch move cancels all residuals.
 */
export function suggestCorrection(input: IntervalInput): Suggestion {
  const before = analyze(input);
  if (before.firstMismatch === null) return { status: 'nothing_to_correct' };
  const stillDiffers = before.rows.filter((r) => !r.withinTolerance);
  const rows = stillDiffers.length > 0 ? stillDiffers : [before.rows[before.firstMismatch.intervalIndex]!];
  if (!input.intentConfirmed) {
    return {
      status: 'refused',
      reason: 'intent_unconfirmed',
      stillDiffers: rows,
      text: 'The design intent (ease) is not confirmed, so the difference is only an observation. Confirm the intent before moving a mark.',
    };
  }
  if (!before.totals.compatible) {
    return {
      status: 'refused',
      reason: 'totals_incompatible',
      stillDiffers: rows,
      text:
        `The two seam totals differ by ${formatMm(Math.abs(before.totals.residual))} beyond the declared ease ` +
        `(tolerance ${formatMm(input.tolerance)}). Moving a notch cannot fix a different seam length. Leave the paper pattern for review.`,
    };
  }
  const n = input.landmarks.length - 1;
  const fmj = before.firstMismatch.landmarkIndex;
  const order: number[] = [];
  const first = fmj >= 1 && fmj <= n - 1 ? fmj : fmj - 1;
  if (first >= 1 && first <= n - 1) order.push(first);
  for (let k = 1; k <= n - 1; k++) if (!order.includes(k)) order.push(k);

  const mb = bounds(input.moving);
  let firstFailure: { reason: 'out_of_trace' | 'residuals_dont_cancel'; rows: IntervalRow[]; text: string } | null = null;
  for (const k of order) {
    const delta = neg(before.rows[k - 1]!.cumOffset);
    const fromD = mb[k]!;
    const newD = fromD + delta;
    if (!(newD > mb[k - 1]! && newD < mb[k + 1]!)) {
      firstFailure ??= {
        reason: 'out_of_trace',
        rows,
        text: `Moving the ${input.landmarks[k]!.toLowerCase()} mark by ${formatMm(Math.abs(delta))} would put it outside the traced seam between its neighbouring marks. Leave the paper pattern for review.`,
      };
      continue;
    }
    const after = analyze(withMovingNotch(input, k, newD));
    if (after.firstMismatch === null) {
      const toward = delta < 0 ? input.landmarks[0]! : input.landmarks[n]!;
      return {
        status: 'suggested',
        notchIndex: k - 1,
        landmark: input.landmarks[k]!,
        delta,
        fromD,
        newD,
        after,
        text: `Move the ${input.landmarks[k]!.toLowerCase()} mark on ${input.moving.name} ${formatMm(Math.abs(delta))} toward ${toward.toLowerCase()}, from ${formatMm(fromD)} to ${formatMm(newD)}.`,
      };
    }
    firstFailure ??= {
      reason: 'residuals_dont_cancel',
      rows: after.rows.filter((r) => !r.withinTolerance),
      text:
        `Moving the ${input.landmarks[k]!.toLowerCase()} mark by ${formatMm(Math.abs(delta))} fixes one interval but leaves ` +
        `${after.rows.filter((r) => !r.withinTolerance).map((r) => `${r.name} off by ${formatMm(r.residual)}`).join(' and ')}. ` +
        'One notch move cannot reconcile every interval. Leave the paper pattern for review.',
    };
  }
  const f = firstFailure ?? {
    reason: 'residuals_dont_cancel' as const,
    rows,
    text: 'There is no notch to move between the intervals. Leave the paper pattern for review.',
  };
  return { status: 'refused', reason: f.reason, stillDiffers: f.rows, text: f.text };
}

/** Apply a suggestion's move to the moving piece's walk-order notches (returns a new array). */
export function applyNotchMove(notches: number[], notchIndex: number, newD: number): number[] {
  const out = notches.slice();
  out[notchIndex] = newD;
  return out;
}
