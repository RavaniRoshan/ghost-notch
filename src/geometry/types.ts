/**
 * Ghost Notch geometry types. FROZEN (see CONTRACT.md).
 * All lengths are millimetres (mm) unless a name ends in Px. Frame: x right, y down (SVG).
 * Angles are radians in that frame, so a positive sweep turns clockwise on screen.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface LineSeg {
  kind: 'line';
  a: Pt;
  b: Pt;
}

/** Circular arc. Point at angle t is c + r*(cos t, sin t). Runs from angle a0 to a0 + sweep. */
export interface ArcSeg {
  kind: 'arc';
  c: Pt;
  r: number;
  a0: number;
  sweep: number;
}

export interface CubicSeg {
  kind: 'cubic';
  p0: Pt;
  p1: Pt;
  p2: Pt;
  p3: Pt;
}

export type Seg = LineSeg | ArcSeg | CubicSeg;

/** A continuous open path. Plain JSON data; treat as immutable (lengths are cached by identity). */
export interface AnalyticPath {
  segs: Seg[];
}

/** Flattened path. s[i] is the exact analytic distance of vertex pts[i], not a polyline sum. */
export interface Polyline {
  pts: Pt[];
  s: number[];
  tolerance: number;
}

/** SVG-style affine matrix: x' = a*x + c*y + e, y' = b*x + d*y + f. */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

// ---- calibration and tracing -------------------------------------------------------------

export interface Calibration {
  mmPerPx: number;
  pxDistance: number;
  knownMm: number;
}

export type CalibrationErrorCode =
  | 'invalid_input'
  | 'invalid_distance'
  | 'coincident_points'
  | 'points_too_close';

export interface CalibrationError {
  code: CalibrationErrorCode;
  message: string;
}

export type TraceErrorCode = 'insufficient_points' | 'zero_length_segment' | 'non_finite';

export interface TraceError {
  code: TraceErrorCode;
  /** Index of the first offending point. */
  index: number;
  message: string;
}

export type ProjectionResult =
  | { ok: true; s: number; point: Pt; distance: number }
  | { ok: false; reason: 'too_far' | 'invalid'; distance: number };

// ---- intervals, verdicts, corrections ----------------------------------------------------

/** A piece in walk order: distance 0 is the shared start landmark. */
export interface OrientedPiece {
  name: string;
  path: AnalyticPath;
  /** Total arc length in mm. */
  length: number;
  /** Interior notch distances in mm from the walk start, strictly ascending. */
  notches: number[];
}

export interface IntervalInput {
  reference: OrientedPiece;
  moving: OrientedPiece;
  /** Landmark names in walk order, length = notches + 2 (start, interior..., end). */
  landmarks: string[];
  /** Declared intended ease per interval, mm, positive = moving is meant to be longer. */
  ease: number[];
  /** Measurement tolerance, mm. */
  tolerance: number;
  /** False for imports until the maker confirms intent: differences become observations. */
  intentConfirmed: boolean;
}

export interface IntervalRow {
  index: number;
  name: string;
  from: string;
  to: string;
  refLen: number;
  movLen: number;
  ease: number;
  /** movLen - refLen - ease. */
  residual: number;
  /** Offset of the moving mark at `to` from the reference mark, ease removed, measured from the start. */
  cumOffset: number;
  /** |residual| <= tolerance. */
  withinTolerance: boolean;
}

export type Verdict = 'match' | 'mismatch' | 'observation';

export interface Totals {
  ref: number;
  moving: number;
  ease: number;
  /** moving - ref - sum(ease). */
  residual: number;
  /** |residual| <= tolerance. */
  compatible: boolean;
}

export interface FirstMismatch {
  /** Index into landmarks of the first landmark whose interval residual or cumulative offset is out of tolerance. */
  landmarkIndex: number;
  landmark: string;
  intervalIndex: number;
  /** Walk distance of that landmark on the reference. */
  refD: number;
  /** Walk distance of that landmark on the moving piece. */
  movD: number;
  /** Signed cumulative offset (movD - refD - cumulative ease). Positive = late. */
  offset: number;
}

export interface Analysis {
  rows: IntervalRow[];
  totals: Totals;
  verdict: Verdict;
  firstMismatch: FirstMismatch | null;
}

export interface MismatchDescription {
  /** The piece whose mark is off (the moving piece). */
  piece: string;
  mark: string;
  direction: 'late' | 'early';
  mm: number;
  /** Landmark the distance is measured from (walk start). */
  fromEdge: string;
  /** True when the verdict is `observation`. */
  observation: boolean;
  text: string;
}

export type RefusalReason =
  | 'totals_incompatible'
  | 'residuals_dont_cancel'
  | 'out_of_trace'
  | 'intent_unconfirmed';

export type Suggestion =
  | { status: 'nothing_to_correct' }
  | {
      status: 'suggested';
      /** Index into moving.notches. */
      notchIndex: number;
      landmark: string;
      /** Signed move in the walk direction, mm. Negative = toward the walk start. */
      delta: number;
      fromD: number;
      newD: number;
      /** Analysis after the move, ease unchanged. */
      after: Analysis;
      text: string;
    }
  | {
      status: 'refused';
      reason: RefusalReason;
      /** Intervals that still differ (before any move, or after the best single move). */
      stillDiffers: IntervalRow[];
      text: string;
    };

export interface WalkPose {
  /** Rotation in radians applied to the moving piece. */
  theta: number;
  matrix: Matrix;
  /** Where the moving point lands (= the reference point at distance d). */
  point: Pt;
  /** Unit tangent of the reference at d. */
  tangent: Pt;
}
