import type { AnalyticPath, BBox, IntervalInput, Pt } from '../geometry/types';
import generated from './generated.json';

/** Landmark names in walk order (center back to front). */
export const LANDMARKS: string[] = generated.labels;
/** Seam allowance drawn for display only; cut edges are never measured. */
export const CUT_OFFSET_MM: number = generated.cutOffsetMm;
export const DEFAULT_TOLERANCE_MM = 2;

export interface FixturePiece {
  id: string;
  name: string;
  /** Stitching line. The only geometry that is measured. */
  path: AnalyticPath;
  /** Display-only cut edge (stitch line offset by CUT_OFFSET_MM). */
  cutEdge: AnalyticPath;
  length: number;
  /** Interior notch distances along `path`, mm (from scripts/gen-fixtures.mjs, closed form). */
  notches: number[];
  notchPoints: Pt[];
  /** Box around stitch line and cut edge; every fixture fits 175 x 90 mm. */
  bbox: BBox;
}

type Raw = (typeof generated)['pieces'][keyof (typeof generated)['pieces']];
const make = (id: string, raw: Raw): FixturePiece => ({
  id,
  name: raw.name,
  path: raw.path as AnalyticPath,
  cutEdge: raw.cutEdge as AnalyticPath,
  length: raw.length,
  notches: raw.notches,
  notchPoints: raw.notchPoints,
  bbox: raw.bbox,
});

export const pieces = {
  neckline: make('neckline', generated.pieces.neckline),
  collar: make('collar', generated.pieces.collar),
  collarEase: make('collarEase', generated.pieces.collarEase),
  collarLong: make('collarLong', generated.pieces.collarLong),
} as const;

export interface FixtureCase {
  id: 'signature' | 'ease' | 'totalMismatch';
  title: string;
  reference: FixturePiece;
  moving: FixturePiece;
  ease: number[];
  tolerance: number;
  intentConfirmed: boolean;
}

/** Named cases. signature: 72/108 vs 84/96, zero ease. ease: +6 excess with +6 declared. totalMismatch: 192 vs 180 mm. */
export const cases: Record<FixtureCase['id'], FixtureCase> = {
  signature: {
    id: 'signature',
    title: 'Vampire cloak collar on neckline, zero ease',
    reference: pieces.neckline,
    moving: pieces.collar,
    ease: [0, 0],
    tolerance: DEFAULT_TOLERANCE_MM,
    intentConfirmed: true,
  },
  ease: {
    id: 'ease',
    title: 'Collar 6 mm longer with +6 mm ease declared on the first interval',
    reference: pieces.neckline,
    moving: pieces.collarEase,
    ease: [6, 0],
    tolerance: DEFAULT_TOLERANCE_MM,
    intentConfirmed: true,
  },
  totalMismatch: {
    id: 'totalMismatch',
    title: 'Collar seam is 12 mm longer in total, zero ease',
    reference: pieces.neckline,
    moving: pieces.collarLong,
    ease: [0, 0],
    tolerance: DEFAULT_TOLERANCE_MM,
    intentConfirmed: true,
  },
};

/** Walk-order analysis input for a case (fixtures are stored start-to-end, so no reorientation is needed). */
export function caseInput(c: FixtureCase): IntervalInput {
  return {
    reference: { name: c.reference.name, path: c.reference.path, length: c.reference.length, notches: c.reference.notches.slice() },
    moving: { name: c.moving.name, path: c.moving.path, length: c.moving.length, notches: c.moving.notches.slice() },
    landmarks: LANDMARKS.slice(),
    ease: c.ease.slice(),
    tolerance: c.tolerance,
    intentConfirmed: c.intentConfirmed,
  };
}
