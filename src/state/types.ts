import type { AnalyticPath, Pt } from '../geometry/types';

export type Screen = 'workbench' | 'import' | 'print';
export type PaperSize = 'A4' | 'Letter';

/** Two stable image-px points and the known distance between them. */
export interface ScaleInput {
  a: Pt;
  b: Pt;
  knownMm: number;
}

export interface ImageInfo {
  name: string;
  widthPx: number;
  heightPx: number;
}

/** One pattern piece as entered by the maker. Original data: never edited by notch moves. */
export interface PieceInput {
  id: string;
  name: string;
  source: 'sample' | 'imported';
  /** Hand-traced results are estimates and must be labelled so. */
  estimate: boolean;
  /** Sample pieces carry exact analytic geometry in mm. Imported pieces have null and use tracePx + scale. */
  analytic: AnalyticPath | null;
  /** Hand trace in stable image px (unrounded floats, image pixel grid, y down). */
  tracePx: Pt[];
  scale: ScaleInput | null;
  image: ImageInfo | null;
  /** Display-only cut edge in mm (samples only). */
  cutEdge: AnalyticPath | null;
  /**
   * Which end of the stored trace is the shared start landmark (landmarks[0]).
   * 'first' = trace order already runs start landmark to end landmark.
   */
  startsAt: 'first' | 'last';
  /**
   * Interior notch distances along the STORED trace from its first point, mm.
   * notches[i] is the mark for landmarks[i + 1]. Always ascending in landmark order,
   * which means descending trace distance when startsAt is 'last'.
   */
  notches: number[];
  /** True when both trace ends can be found on the paper pattern (needed for print registration). */
  endsIdentifiable: boolean;
}

export interface Pending {
  /** Index into the moving piece's walk-order notches. */
  notchIndex: number;
  landmark: string;
  /** Signed move in the walk direction, mm. */
  delta: number;
  fromD: number;
  newD: number;
}

export interface UiState {
  /** Walk distance travelled, mm. Does not change measurements. Reset by every measurement change. */
  playhead: number;
  playing: boolean;
  /** null = follow the system setting. */
  reducedMotion: boolean | null;
}

export interface AppState {
  screen: Screen;
  /** Increments on every action that changes a measurement input or the working copy. */
  revision: number;
  pieces: [PieceInput, PieceInput];
  referenceId: string;
  /** Landmark names in canonical order (start landmark first). pieces[i].notches.length = landmarks.length - 2. */
  landmarks: string[];
  /** True walks from the last landmark to the first. */
  walkReversed: boolean;
  /** Declared intended ease per interval in canonical order, mm, moving minus reference. */
  ease: number[];
  tolerance: number;
  intentConfirmed: boolean;
  /** Working copy: the moving piece's stored-trace notches after edits, or null when equal to the original. */
  working: number[] | null;
  past: Array<number[] | null>;
  future: Array<number[] | null>;
  pending: Pending | null;
  compare: boolean;
  paper: PaperSize;
  ui: UiState;
  lastError: { code: string; message: string } | null;
}

export type Action =
  // navigation and lifecycle
  | { type: 'NAVIGATE'; screen: Screen }
  | { type: 'LOAD_SAMPLE' }
  | { type: 'LOAD_CASE'; caseId: 'signature' | 'ease' | 'totalMismatch' }
  | { type: 'START_IMPORT' }
  | { type: 'START_OVER' }
  | { type: 'DISMISS_ERROR' }
  // input edits: each clears the working copy, history, pending correction and playhead, and bumps revision
  | { type: 'SET_PIECE'; piece: PieceInput }
  | { type: 'SET_SCALE'; pieceId: string; scale: ScaleInput | null }
  | { type: 'SET_TRACE'; pieceId: string; tracePx: Pt[] }
  | { type: 'SET_PIECE_NOTCHES'; pieceId: string; notches: number[] }
  | { type: 'SET_STARTS_AT'; pieceId: string; startsAt: 'first' | 'last' }
  | { type: 'SET_ENDS_IDENTIFIABLE'; pieceId: string; value: boolean }
  | { type: 'SET_WALK_REVERSED'; reversed: boolean }
  | { type: 'SET_LANDMARKS'; names: string[] }
  | { type: 'SET_REFERENCE'; pieceId: string }
  | { type: 'SET_EASE'; index: number; value: number }
  | { type: 'SET_INTENT_CONFIRMED'; value: boolean }
  | { type: 'SET_TOLERANCE'; value: number }
  // working-copy edits (history): notch positions are walk-order on the moving piece
  | { type: 'SET_NOTCH'; index: number; d: number }
  | { type: 'MOVE_NOTCH_BY'; index: number; delta: number }
  | { type: 'PREVIEW_CORRECTION' }
  | { type: 'CLEAR_PENDING' }
  | { type: 'APPLY_CORRECTION' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'REVERT' }
  | { type: 'SET_COMPARE'; on: boolean }
  // presentation only
  | { type: 'SET_PLAYHEAD'; d: number }
  | { type: 'SET_PLAYING'; playing: boolean }
  | { type: 'SET_REDUCED_MOTION'; value: boolean | null }
  | { type: 'SET_PAPER'; paper: PaperSize };
