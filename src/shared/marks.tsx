export type MarkKind = 'reference' | 'old' | 'new';

/** Text label for each mark. Always show it beside or in the legend: shape and text carry meaning, not colour. */
export const MARK_LABELS: Record<MarkKind, string> = {
  reference: 'Reference mark',
  old: 'Old mark',
  new: 'New mark',
};

/**
 * Glyph shapes, distinct without colour:
 *   reference = solid triangle pointing at the line, old = open square with a cross (struck out),
 *   new = solid circle inside a ring.
 * Drawn centred on (0,0) in the caller's units; `size` is the overall width.
 */
export function MarkGlyph({
  kind,
  x,
  y,
  size = 4,
  className,
  strokeWidth = size / 8,
}: {
  kind: MarkKind;
  x: number;
  y: number;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const h = size / 2;
  const common = { stroke: 'currentColor', strokeWidth, vectorEffect: 'non-scaling-stroke' as const };
  return (
    <g transform={`translate(${x} ${y})`} className={className} data-mark={kind} aria-hidden="true">
      {kind === 'reference' && <path d={`M0 ${-h} L${h} ${h} L${-h} ${h} Z`} fill="currentColor" {...common} />}
      {kind === 'old' && (
        <>
          <rect x={-h} y={-h} width={size} height={size} fill="none" {...common} />
          <path d={`M${-h} ${-h} L${h} ${h} M${h} ${-h} L${-h} ${h}`} fill="none" {...common} />
        </>
      )}
      {kind === 'new' && (
        <>
          <circle r={h} fill="none" {...common} />
          <circle r={h * 0.5} fill="currentColor" {...common} />
        </>
      )}
    </g>
  );
}
