import { MarkGlyph } from '../shared';
import { SLIP } from '../shared';
import type { Drawing, DrawMark } from './drawing';
import { TITLE_H } from './originals';
import type { OriginalSheet } from './originals';

const FONT_FAMILY = 'Arial, Helvetica, sans-serif';
const INK = '#000';

const GLYPH_KIND = { reg: 'reference', reference: 'reference', old: 'old', new: 'new' } as const;

function Mark({ m }: { m: DrawMark }) {
  return (
    <g data-testid={m.testid ?? undefined} data-mark-kind={m.kind} style={{ color: INK }}>
      {m.tick && (
        <line
          x1={m.tick.x1}
          y1={m.tick.y1}
          x2={m.tick.x2}
          y2={m.tick.y2}
          stroke={INK}
          strokeWidth={m.kind === 'old' ? 0.4 : m.kind === 'new' ? 0.8 : 0.5}
          strokeDasharray={m.tick.dashed ? '1.2 0.9' : undefined}
        />
      )}
      <MarkGlyph kind={GLYPH_KIND[m.kind]} x={m.x} y={m.y} size={4} strokeWidth={1.6} />
    </g>
  );
}

/** Drawing contents in mm user units (1 unit = 1 mm). Used by the slip and by the printable originals. */
export function DrawingContent({ d }: { d: Drawing }) {
  return (
    <g fontFamily={FONT_FAMILY} fill={INK}>
      {d.cut && <polyline points={d.cut} fill="none" stroke="#555" strokeWidth={0.3} strokeDasharray="2 1.5" />}
      {d.highlight && (
        <polyline points={d.highlight} fill="none" stroke="#bdbdbd" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      )}
      <polyline points={d.line} fill="none" stroke={INK} strokeWidth={0.6} strokeLinejoin="round" strokeLinecap="butt" />
      <polyline points={d.chevron} fill="none" stroke={INK} strokeWidth={0.7} strokeLinejoin="miter" />
      {d.moveArrow && <polygon points={d.moveArrow} fill={INK} />}
      {d.marks.map((m, i) => (
        <Mark key={i} m={m} />
      ))}
      {d.texts.map((t, i) => (
        <text key={i} x={t.x} y={t.y} fontSize={t.size} textAnchor={t.anchor} fontWeight={t.bold ? 700 : 400}>
          {t.text}
        </text>
      ))}
    </g>
  );
}

/** The slip drawing: SVG sized in mm with a viewBox in mm, so one unit is exactly one mm. */
export function DrawingSvg({ d, label }: { d: Drawing; label: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={`${d.width}mm`}
      height={`${d.height}mm`}
      viewBox={`0 0 ${d.width} ${d.height}`}
      role="img"
      aria-label={label}
      data-testid="slip-drawing"
      style={{ display: 'block' }}
    >
      <DrawingContent d={d} />
    </svg>
  );
}

const BAR_TICKS = [0, 10, 20, 30, 40, 50];

/** The 50 mm bar as filled rectangles only (strokes would add width). Spans exactly 0..50 user units. */
export function BarContent({ x = 0, y = 0 }: { x?: number; y?: number }) {
  const L = SLIP.barMm;
  return (
    <g transform={`translate(${x} ${y})`} fill={INK}>
      <rect x={0} y={2.5} width={L} height={1.5} />
      {BAR_TICKS.map((t) => (
        <rect key={t} x={Math.min(Math.max(t - 0.25, 0), L - 0.5)} y={0} width={0.5} height={5} />
      ))}
    </g>
  );
}

export function BarSvg({ testid = 'slip-bar-50mm' }: { testid?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={`${SLIP.barMm}mm`}
      height="5mm"
      viewBox={`0 0 ${SLIP.barMm} 5`}
      role="img"
      aria-label="50 mm calibration bar"
      data-testid={testid}
      data-bar-mm={SLIP.barMm}
      style={{ display: 'block' }}
    >
      <BarContent />
    </svg>
  );
}

/** One printable original example piece as a single SVG (title, drawing at 1:1, 50 mm bar). */
export function OriginalSheetSvg({ sheet }: { sheet: OriginalSheet }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={`${sheet.width}mm`}
      height={`${sheet.height}mm`}
      viewBox={`0 0 ${sheet.width} ${sheet.height}`}
      role="img"
      aria-label={`${sheet.title}. Actual size.`}
      data-testid={`original-${sheet.id}`}
      style={{ display: 'block', background: '#fff' }}
    >
      <rect x={0} y={0} width={sheet.width} height={sheet.height} fill="#fff" />
      <g fontFamily={FONT_FAMILY} fill={INK}>
        <text x={0} y={6} fontSize={5} fontWeight={700}>
          {sheet.title}
        </text>
        <text x={0} y={12} fontSize={3.4}>
          {sheet.subtitle}
        </text>
      </g>
      <g transform={`translate(0 ${TITLE_H})`}>
        <DrawingContent d={sheet.drawing} />
      </g>
      <g data-testid={`original-bar-${sheet.id}`}>
        <BarContent x={sheet.barX} y={sheet.barY} />
      </g>
      <text x={sheet.barX + 54} y={sheet.barY + 4} fontSize={3.2} fontFamily={FONT_FAMILY} fill={INK}>
        50 mm check bar
      </text>
    </svg>
  );
}
