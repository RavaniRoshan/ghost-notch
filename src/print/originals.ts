import { LANDMARKS, pieces } from '../fixtures';
import type { FixturePiece } from '../fixtures';
import { formatMm } from '../geometry';
import { DRAW_W, buildDrawing } from './drawing';
import type { Drawing } from './drawing';

export type OriginalId = 'neckline' | 'collar';

export const ORIGINAL_IDS: OriginalId[] = ['neckline', 'collar'];

export const ORIGINAL_FILE: Record<OriginalId, string> = {
  neckline: 'neckline-actual-size.svg',
  collar: 'collar-actual-size.svg',
};

const TITLE_H = 17;
const BAR_GAP = 6;
const BAR_H = 5;

export interface OriginalSheet {
  id: OriginalId;
  piece: FixturePiece;
  role: string;
  title: string;
  subtitle: string;
  drawing: Drawing;
  /** Position of the 50 mm bar inside the sheet SVG, mm. */
  barX: number;
  barY: number;
  width: number;
  height: number;
}

/** A printable original example piece: the same fixture data the workbench draws, at 1:1, with a 50 mm bar. */
export function buildOriginal(id: OriginalId): OriginalSheet {
  const piece = pieces[id];
  const isRef = id === 'neckline';
  const start = LANDMARKS[0] ?? 'Start';
  const end = LANDMARKS[LANDMARKS.length - 1] ?? 'End';
  const r = buildDrawing({
    path: piece.path,
    d0: 0,
    d1: piece.length,
    cutEdge: piece.cutEdge,
    refs: [
      { d: 0, lines: ['Start', `${start} end`] },
      { d: piece.length, lines: ['End', `${end} end`] },
    ],
    marks: piece.notches.map((d, i) => ({
      kind: isRef ? ('reference' as const) : ('old' as const),
      d,
      lines: [`${LANDMARKS[i + 1] ?? 'Mark'} notch`, `${formatMm(d)} from ${start}`],
      side: 1 as const,
    })),
    walkText: `Walk direction: ${start} to ${end} (follow the chevron). Distances run from ${start}.`,
  });
  if (!r.fits) throw new Error(`Original ${id} does not fit the page at actual size (${r.needW} x ${r.needH} mm)`);
  const barY = TITLE_H + r.drawing.height + BAR_GAP;
  return {
    id,
    piece,
    role: isRef ? 'reference piece' : 'moving piece',
    title: `Ghost Notch original: ${piece.name} (${isRef ? 'reference piece' : 'moving piece'})`,
    subtitle: 'Print at 100% (actual size). Measure the bar below: it must read 50 mm.',
    drawing: r.drawing,
    barX: 0,
    barY,
    width: DRAW_W,
    height: barY + BAR_H + 1,
  };
}

export { TITLE_H };
