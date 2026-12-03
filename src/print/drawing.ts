import { pathLength, pointAt, tangentAt } from '../geometry';
import type { AnalyticPath, Pt } from '../geometry';

/** Drawing area on the slip, mm. Width is the full safe width; the height is the room left for the drawing. */
export const DRAW_W = 190;
export const DRAW_MAX_H = 110;
export const FONT = 3.2;
const PAD = 2;
const STEP = 0.25;
const TICK = 7;
const GLYPH = 4;

export type DrawMarkKind = 'reg' | 'old' | 'new' | 'reference';
export type Anchor = 'start' | 'middle' | 'end';

export interface DrawText {
  x: number;
  y: number;
  anchor: Anchor;
  size: number;
  text: string;
  bold?: boolean;
}

export interface DrawMark {
  kind: DrawMarkKind;
  x: number;
  y: number;
  /** Tick across the stitching line at the mark. */
  tick: { x1: number; y1: number; x2: number; y2: number; dashed: boolean } | null;
  testid: string | null;
}

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Drawing {
  width: number;
  height: number;
  line: string;
  cut: string | null;
  highlight: string | null;
  /** Filled arrowhead (triangle points) on the highlight, showing the direction of the move. */
  moveArrow: string | null;
  /** Open chevron on the stitching line showing the walk direction. */
  chevron: string;
  marks: DrawMark[];
  texts: DrawText[];
  /** Every element is inside [0,width] x [0,height] (the test asserts it from this box). */
  extents: Rect;
}

export type DrawResult = { fits: true; drawing: Drawing } | { fits: false; needW: number; needH: number };

export interface RefSpec {
  d: number;
  lines: string[];
  testid?: string;
}
export interface MarkSpec {
  kind: 'old' | 'new' | 'reference';
  d: number;
  lines: string[];
  /** +1 puts the label on the left-hand normal side, -1 on the other. */
  side: 1 | -1;
  testid?: string;
}
export interface DrawSpec {
  path: AnalyticPath;
  d0: number;
  d1: number;
  cutEdge?: AnalyticPath | null;
  refs: RefSpec[];
  marks: MarkSpec[];
  move?: { from: number; to: number } | null;
  walkText: string;
}

const clampD = (path: AnalyticPath, d: number) => Math.min(Math.max(d, 0), pathLength(path));

function sample(path: AnalyticPath, a: number, b: number): Pt[] {
  const out: Pt[] = [];
  const lo = clampD(path, Math.min(a, b));
  const hi = clampD(path, Math.max(a, b));
  const n = Math.max(1, Math.ceil((hi - lo) / STEP));
  for (let i = 0; i <= n; i++) out.push(pointAt(path, lo + ((hi - lo) * i) / n));
  return out;
}

function textRect(t: DrawText): Rect {
  const w = t.size * 0.58 * t.text.length;
  const x0 = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
  return { minX: x0, maxX: x0 + w, minY: t.y - t.size, maxY: t.y + t.size * 0.25 };
}

/**
 * Lay out one drawing at 1:1 in mm. Returns `fits: false` with the size needed when the content is wider than
 * DRAW_W or taller than DRAW_MAX_H: the caller must then say so. Nothing is ever scaled down.
 */
export function buildDrawing(spec: DrawSpec): DrawResult {
  const { path } = spec;
  const stitch = sample(path, spec.d0, spec.d1);
  const cut = spec.cutEdge ? sample(spec.cutEdge, 0, pathLength(spec.cutEdge)) : null;
  const rects: Rect[] = [];
  const grow = (pts: Pt[], r = 0) => {
    for (const p of pts) rects.push({ minX: p.x - r, maxX: p.x + r, minY: p.y - r, maxY: p.y + r });
  };
  grow(stitch, 0.4);
  if (cut) grow(cut, 0.2);
  const cy = stitch.reduce((s, p) => s + p.y, 0) / stitch.length;

  const marks: DrawMark[] = [];
  const texts: DrawText[] = [];
  const addText = (t: DrawText) => {
    texts.push(t);
    rects.push(textRect(t));
  };
  const lh = FONT * 1.15;

  spec.refs.forEach((r, i) => {
    const p = pointAt(path, clampD(path, r.d));
    marks.push({ kind: 'reg', x: p.x, y: p.y, tick: null, testid: r.testid ?? null });
    grow([p], GLYPH / 2 + 0.3);
    const above = p.y <= cy;
    const anchor: Anchor = spec.refs.length === 1 ? 'middle' : i === 0 ? 'start' : 'end';
    const x = anchor === 'start' ? p.x - GLYPH / 2 : anchor === 'end' ? p.x + GLYPH / 2 : p.x;
    r.lines.forEach((text, k) => {
      const y = above ? p.y - GLYPH - (r.lines.length - 1 - k) * lh : p.y + GLYPH + FONT + k * lh;
      addText({ x, y, anchor, size: FONT, text, bold: k === 0 });
    });
  });

  for (const m of spec.marks) {
    const p = pointAt(path, clampD(path, m.d));
    const t = tangentAt(path, clampD(path, m.d));
    const n = { x: -t.y * m.side, y: t.x * m.side };
    const tick = {
      x1: p.x - n.x * TICK,
      y1: p.y - n.y * TICK,
      x2: p.x + n.x * TICK,
      y2: p.y + n.y * TICK,
      dashed: m.kind === 'old',
    };
    marks.push({ kind: m.kind, x: p.x, y: p.y, tick, testid: m.testid ?? null });
    grow([p], GLYPH / 2 + 0.3);
    grow([{ x: tick.x1, y: tick.y1 }, { x: tick.x2, y: tick.y2 }], 0.4);
    const lx = p.x + n.x * (TICK + 1);
    const ly = p.y + n.y * (TICK + 1);
    const anchor: Anchor = n.x > 0.4 ? 'start' : n.x < -0.4 ? 'end' : 'middle';
    m.lines.forEach((text, k) => {
      const y = n.y > 0 ? ly + FONT + k * lh : ly - 0.8 - (m.lines.length - 1 - k) * lh;
      addText({ x: lx, y, anchor, size: FONT, text, bold: k === 0 });
    });
  }

  let highlight: string | null = null;
  let moveArrow: string | null = null;
  if (spec.move && Math.abs(spec.move.to - spec.move.from) > 1e-9) {
    const seg = sample(path, spec.move.from, spec.move.to);
    highlight = seg.map((q) => `${q.x},${q.y}`).join(' ');
    const mid = (spec.move.from + spec.move.to) / 2;
    const c = pointAt(path, mid);
    const t = tangentAt(path, mid);
    const s = Math.sign(spec.move.to - spec.move.from);
    moveArrow = triangle(c, { x: t.x * s, y: t.y * s }, 3.6);
    grow([c], 2);
  }

  // Walk-direction chevron: placed where it clears every mark.
  const others = [...spec.refs.map((r) => r.d), ...spec.marks.map((m) => m.d)];
  const span = spec.d1 - spec.d0;
  let best = spec.d0 + span / 2;
  let bestGap = -1;
  for (let k = 1; k <= 9; k++) {
    const d = spec.d0 + (span * k) / 10;
    const gap = Math.min(...others.map((o) => Math.abs(o - d)), Infinity);
    if (gap > bestGap) {
      bestGap = gap;
      best = d;
    }
  }
  const cp = pointAt(path, best);
  const ct = tangentAt(path, best);
  const chevron = chevronPath(cp, ct, 3.2);
  grow([cp], 4);

  // Header line above the content.
  const content = union(rects);
  addText({ x: content.minX, y: content.minY - 1.5, anchor: 'start', size: FONT, text: spec.walkText });
  const all = union(rects);

  const needW = all.maxX - all.minX;
  const needH = all.maxY - all.minY + 2 * PAD;
  if (needW > DRAW_W || needH > DRAW_MAX_H) return { fits: false, needW, needH };

  const dx = (DRAW_W - needW) / 2 - all.minX;
  const dy = PAD - all.minY;
  const mv = (p: Pt): Pt => ({ x: p.x + dx, y: p.y + dy });
  const pts = (a: Pt[]) => a.map((q) => `${r3(q.x + dx)},${r3(q.y + dy)}`).join(' ');
  const shiftStr = (s: string) =>
    s
      .split(' ')
      .map((pair) => {
        const [x, y] = pair.split(',').map(Number) as [number, number];
        return `${r3(x + dx)},${r3(y + dy)}`;
      })
      .join(' ');

  const drawing: Drawing = {
    width: DRAW_W,
    height: needH,
    line: pts(stitch),
    cut: cut ? pts(cut) : null,
    highlight: highlight ? shiftStr(highlight) : null,
    moveArrow: moveArrow ? shiftStr(moveArrow) : null,
    chevron: shiftStr(chevron),
    marks: marks.map((m) => ({
      ...m,
      ...mv(m),
      tick: m.tick
        ? { ...m.tick, x1: m.tick.x1 + dx, y1: m.tick.y1 + dy, x2: m.tick.x2 + dx, y2: m.tick.y2 + dy }
        : null,
    })),
    texts: texts.map((t) => ({ ...t, x: t.x + dx, y: t.y + dy })),
    extents: { minX: all.minX + dx, maxX: all.maxX + dx, minY: all.minY + dy, maxY: all.maxY + dy },
  };
  return { fits: true, drawing };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

function union(rs: Rect[]): Rect {
  return rs.reduce(
    (a, r) => ({
      minX: Math.min(a.minX, r.minX),
      maxX: Math.max(a.maxX, r.maxX),
      minY: Math.min(a.minY, r.minY),
      maxY: Math.max(a.maxY, r.maxY),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
  );
}

function triangle(c: Pt, t: Pt, size: number): string {
  const n = { x: -t.y, y: t.x };
  const h = size / 2;
  const a = { x: c.x + t.x * h, y: c.y + t.y * h };
  const b = { x: c.x - t.x * h + n.x * h, y: c.y - t.y * h + n.y * h };
  const d = { x: c.x - t.x * h - n.x * h, y: c.y - t.y * h - n.y * h };
  return `${a.x},${a.y} ${b.x},${b.y} ${d.x},${d.y}`;
}

function chevronPath(c: Pt, t: Pt, size: number): string {
  const n = { x: -t.y, y: t.x };
  const tip = { x: c.x + t.x * size, y: c.y + t.y * size };
  const a = { x: c.x - t.x * size * 0.2 + n.x * size, y: c.y - t.y * size * 0.2 + n.y * size };
  const b = { x: c.x - t.x * size * 0.2 - n.x * size, y: c.y - t.y * size * 0.2 - n.y * size };
  return `${a.x},${a.y} ${tip.x},${tip.y} ${b.x},${b.y}`;
}
