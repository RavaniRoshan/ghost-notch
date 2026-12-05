import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flatten, formatMm, pathLength, pointAt, reversePath, walkPose } from '../geometry';
import type { Analysis, AnalyticPath, IntervalInput, Matrix, MismatchDescription, Pt } from '../geometry/types';
import type { PieceInput } from '../state';
import { MARK_LABELS, MarkGlyph, STRINGS } from '../shared';

const DISPLAY_TOL = 0.1;
const LABEL_TOP_PX = 44;
const LABEL_BOTTOM_PX = 30;
const apply = (m: Matrix, p: Pt): Pt => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
const matrixCss = (m: Matrix) => `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`;

/** Paper band between the stitching line and its display-only cutting edge. */
function band(stitch: AnalyticPath, cut: AnalyticPath | null): Pt[] {
  const s = flatten(stitch, DISPLAY_TOL).pts;
  if (!cut) return s;
  return [...s, ...flatten(cut, DISPLAY_TOL).pts.slice().reverse()];
}
const poly = (pts: Pt[]): string => pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
const line = (pts: Pt[]): string => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');

interface Props {
  input: IntervalInput;
  original: IntervalInput;
  analysis: Analysis;
  refPiece: PieceInput;
  movPiece: PieceInput;
  /** True when the walk-order path is the reverse of the stored one (per piece). */
  refFlipped: boolean;
  movFlipped: boolean;
  playhead: number;
  pendingNewD: number | null;
  modified: boolean;
  compare: boolean;
  mismatch: MismatchDescription | null;
}

/** The pattern: reference piece fixed, the moving piece's real contour as a translucent ghost walking along it. */
export function Figure(p: Props) {
  const { input, analysis } = p;
  const refPath = input.reference.path;
  const movPath = input.moving.path;
  const L = pathLength(refPath);

  const geo = useMemo(() => {
    const orient = (c: AnalyticPath | null, flip: boolean): AnalyticPath | null => (c && flip ? reversePath(c) : c);
    const refBand = band(refPath, orient(p.refPiece.cutEdge, p.refFlipped));
    const movCut = orient(p.movPiece.cutEdge, p.movFlipped);
    const movBand = band(movPath, movCut);
    const movStitch = flatten(movPath, DISPLAY_TOL).pts;
    const refStitch = flatten(refPath, DISPLAY_TOL).pts;
    const movCutPts = movCut ? flatten(movCut, DISPLAY_TOL).pts : [];
    const refCut = orient(p.refPiece.cutEdge, p.refFlipped);
    const refCutPts = refCut ? flatten(refCut, DISPLAY_TOL).pts : [];
    // View box: the reference plus the ghost at a spread of poses, so the picture never jumps.
    const all: Pt[] = [...refBand];
    // The walk runs from the start to the stop (or the end when nothing mismatches), so those are the poses to frame.
    // shortcut: scrubbing past the stop can push the ghost partly out of frame, when that matters add the end pose back.
    const stops = [0, analysis.firstMismatch ? analysis.firstMismatch.refD : L];
    for (const d of stops) {
      const m = walkPose(refPath, movPath, d).matrix;
      for (const q of movBand) all.push(apply(m, q));
    }
    const xs = all.map((q) => q.x);
    const ys = all.map((q) => q.y);
    const pad = 12; // framing only: a little air around the curves so the ghost never touches the edge
    const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad;
    const minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
    return { refBand, movBand, movStitch, refStitch, movCutPts, refCutPts, box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refPath, movPath, p.refFlipped, p.movFlipped, p.refPiece, p.movPiece, L, analysis.firstMismatch?.refD]);

  const d = Math.min(Math.max(p.playhead, 0), L);
  const pose = walkPose(refPath, movPath, d);
  const m = pose.matrix;
  // Room for the HTML labels above and below the curves, converted from screen pixels to drawing units (framing only).
  const [cw, setCw] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const k = (cw || 360) / geo.box.w;
  const vb = { x: geo.box.x, w: geo.box.w, y: geo.box.y - LABEL_TOP_PX / k, h: geo.box.h + (LABEL_TOP_PX + LABEL_BOTTOM_PX) / k };
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    setCw(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setCw(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Keep every label inside the box and off the other labels. Runs after each render; only touches margins.
  useLayoutEffect(() => {
    const box = canvasRef.current;
    if (!box) return;
    const labels = Array.from(box.querySelectorAll<HTMLElement>('.wb-lbl'));
    for (const l of labels) { l.style.marginLeft = ''; l.style.marginTop = ''; }
    const c = box.getBoundingClientRect();
    if (c.width === 0) return;
    for (const l of labels) {
      const r = l.getBoundingClientRect();
      if (r.left < c.left + 2) l.style.marginLeft = `${c.left + 2 - r.left}px`;
      else if (r.right > c.right - 2) l.style.marginLeft = `${c.right - 2 - r.right}px`;
    }
    const placed: DOMRect[] = [];
    for (const l of labels) {
      let r = l.getBoundingClientRect();
      for (const o of placed) {
        if (r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom) {
          l.style.marginTop = `${o.top - r.bottom - 2}px`;
          r = l.getBoundingClientRect();
        }
      }
      placed.push(r);
    }
  });
  // Labels near a side edge hang inward instead of being cut off (the shift is a CSS variable read by .wb-lbl).
  const pct = (q: Pt): React.CSSProperties => {
    const x = ((q.x - vb.x) / vb.w) * 100;
    return { left: `${x}%`, top: `${((q.y - vb.y) / vb.h) * 100}%`, ['--tx' as string]: x < 22 ? '-8%' : x > 78 ? '-92%' : '-50%' };
  };

  const refNotchPts = input.reference.notches.map((n) => pointAt(refPath, n));
  const markPt = (n: number) => apply(m, pointAt(movPath, Math.min(n, pathLength(movPath))));
  const oldPts = p.original.moving.notches.map(markPt);
  const curPts = input.moving.notches.map(markPt);
  const pendingPt = p.pendingNewD === null ? null : markPt(p.pendingNewD);
  const fm = analysis.firstMismatch;
  const atStop = !!fm && Math.abs(d - fm.refD) < 0.5;
  const fmIdx = fm ? fm.landmarkIndex - 1 : -1;
  const a = fm && fmIdx >= 0 && fmIdx < refNotchPts.length ? refNotchPts[fmIdx]! : null;
  const b = fm && fmIdx >= 0 && fmIdx < curPts.length ? curPts[fmIdx]! : null;
  const showDim = atStop && a && b && p.mismatch;
  const dimMid = a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
  const lm = input.landmarks;
  const showOldAndNew = p.modified;
  const mark = 'wb-mark';

  return (
    <figure className="wb-figure" data-testid="figure" aria-label="Pattern pieces and the walking ghost">
      <div className="wb-canvas" ref={canvasRef} style={{ aspectRatio: `${vb.w} / ${vb.h}` }}>
        <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role="img" aria-label={`${input.moving.name} ghost at ${formatMm(d)} along ${input.reference.name}`}>
          <defs>
            <pattern id="wb-grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M10 0H0V10" fill="none" stroke="var(--gn-mat-grid)" strokeWidth="0.25" />
            </pattern>
          </defs>
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#wb-grid)" />
          {/* reference piece: warm paper */}
          <polygon points={poly(geo.refBand)} fill="var(--gn-paper)" stroke="var(--gn-paper-edge)" strokeWidth="0.4" data-testid="ref-piece" />
          {geo.refCutPts.length > 0 && <path d={line(geo.refCutPts)} fill="none" stroke="var(--gn-ink-soft)" strokeWidth="0.5" strokeDasharray="2 1.5" data-testid="ref-cut-edge" />}
          <path d={line(geo.refStitch)} fill="none" stroke="var(--gn-ink)" strokeWidth="0.9" data-testid="ref-stitch-line" />
          {/* the ghost: the real collar contour, translucent */}
          <g transform={matrixCss(m)} data-testid="ghost" style={{ transition: 'none' }}>
            <polygon points={poly(geo.movBand)} fill="var(--gn-ghost)" stroke="none" />
            {geo.movCutPts.length > 0 && <path d={line(geo.movCutPts)} fill="none" stroke="var(--gn-ghost-line)" strokeWidth="0.5" strokeDasharray="2 1.5" />}
            <path d={line(geo.movStitch)} fill="none" stroke="var(--gn-ghost-line)" strokeWidth="1" />
          </g>
          {/* marks */}
          {refNotchPts.map((q, i) => (
            <g key={`r${i}`} style={{ color: 'var(--gn-ink)' }}><MarkGlyph kind="reference" x={q.x} y={q.y} size={6} className={mark} /></g>
          ))}
          {(showOldAndNew ? oldPts : curPts).map((q, i) => (
            <g key={`o${i}`} style={{ color: i === fmIdx && fm ? 'var(--gn-thread)' : 'var(--gn-ghost-line)' }}>
              <MarkGlyph kind="old" x={q.x} y={q.y} size={6} className={mark} />
            </g>
          ))}
          {showOldAndNew && curPts.map((q, i) => (
            <g key={`n${i}`} style={{ color: 'var(--gn-ok)' }}><MarkGlyph kind="new" x={q.x} y={q.y} size={6} className={mark} /></g>
          ))}
          {pendingPt && <g style={{ color: 'var(--gn-ok)' }}><MarkGlyph kind="new" x={pendingPt.x} y={pendingPt.y} size={6} className="wb-mark wb-mark-pending" /></g>}
          {showDim && a && b && (
            <g style={{ color: 'var(--gn-thread)' }} data-testid="dimension-line">
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeWidth="1.4" strokeDasharray="1.5 1" />
            </g>
          )}
        </svg>
        {/* labels are HTML so they keep a readable size at any zoom */}
        <span className="wb-lbl" style={pct(pointAt(refPath, 0))}>{lm[0]}</span>
        <span className="wb-lbl" style={pct(pointAt(refPath, L))}>{lm[lm.length - 1]}</span>
        {refNotchPts.map((q, i) => {
          // The label hangs on the side away from the old mark, so it never sits on the mark's square.
          const away = i === fmIdx && b ? (b.x >= q.x ? '-104%' : '4%') : null;
          const st = pct(q);
          return (
            <span key={i} className="wb-lbl wb-lbl-ref" style={away ? { ...st, ['--tx' as string]: away } : st}>{`${lm[i + 1]} (${input.reference.name})`}</span>
          );
        })}
        {showDim && dimMid && p.mismatch && (
          <span className="wb-lbl wb-lbl-dim" style={pct(dimMid)} data-testid="dimension-label">
            {`${formatMm(p.mismatch.mm)} ${p.mismatch.direction}`}
          </span>
        )}
      </div>
      <figcaption className="wb-legend">
        <svg width="16" height="16" viewBox="-4 -4 8 8" aria-hidden="true" style={{ color: 'var(--gn-text)' }}><MarkGlyph kind="reference" x={0} y={0} size={6} strokeWidth={1} /></svg> {MARK_LABELS.reference}
        <svg width="16" height="16" viewBox="-4 -4 8 8" aria-hidden="true" style={{ color: 'var(--gn-thread)' }}><MarkGlyph kind="old" x={0} y={0} size={6} strokeWidth={1} /></svg> {MARK_LABELS.old}
        <svg width="16" height="16" viewBox="-4 -4 8 8" aria-hidden="true" style={{ color: 'var(--gn-ok)' }}><MarkGlyph kind="new" x={0} y={0} size={6} strokeWidth={1} /></svg> {MARK_LABELS.new}
        <span>{STRINGS.stitchingLine}: solid. {STRINGS.cuttingEdge}: dashed.</span>
      </figcaption>
    </figure>
  );
}
