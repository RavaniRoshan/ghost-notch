// Generates src/fixtures/generated.json from scripts/fixture-spec.json.
// Closed-form only (lines and circular arcs): lengths are sums of len, notch points come from
// walking the ops to the notch distance (arc-length inversion in closed form).
// This script does not import the TypeScript geometry engine, so the engine is checked against it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = JSON.parse(readFileSync(join(root, 'scripts', 'fixture-spec.json'), 'utf8'));
const off = spec.cutOffsetMm;

function build(ops) {
  let p = { x: 0, y: 0 };
  let h = 0;
  const segs = [];
  const cut = [];
  const frames = []; // per op: start point, heading, op, for closed-form inversion
  for (const op of ops) {
    const nx = -Math.sin(h), ny = Math.cos(h); // normal on the right of the heading (screen: below for +x)
    frames.push({ p: { ...p }, h, op });
    if (op.type === 'line') {
      const b = { x: p.x + op.len * Math.cos(h), y: p.y + op.len * Math.sin(h) };
      segs.push({ kind: 'line', a: { ...p }, b });
      cut.push({ kind: 'line', a: { x: p.x + off * nx, y: p.y + off * ny }, b: { x: b.x + off * nx, y: b.y + off * ny } });
      p = b;
    } else {
      const s = op.turn;
      const c = { x: p.x + s * op.r * nx, y: p.y + s * op.r * ny };
      const a0 = Math.atan2(p.y - c.y, p.x - c.x);
      const sweep = (s * op.len) / op.r;
      segs.push({ kind: 'arc', c, r: op.r, a0, sweep });
      cut.push({ kind: 'arc', c, r: op.r - s * off, a0, sweep });
      h += sweep;
      p = { x: c.x + op.r * Math.cos(a0 + sweep), y: c.y + op.r * Math.sin(a0 + sweep) };
    }
  }
  return { segs, cut, frames };
}

function pointAtDistance(frames, d) {
  let rest = d;
  for (const { p, h, op } of frames) {
    if (rest <= op.len + 1e-12) {
      if (op.type === 'line') return { x: p.x + rest * Math.cos(h), y: p.y + rest * Math.sin(h) };
      const s = op.turn;
      const nx = -Math.sin(h), ny = Math.cos(h);
      const c = { x: p.x + s * op.r * nx, y: p.y + s * op.r * ny };
      const a = Math.atan2(p.y - c.y, p.x - c.x) + (s * rest) / op.r;
      return { x: c.x + op.r * Math.cos(a), y: c.y + op.r * Math.sin(a) };
    }
    rest -= op.len;
  }
  throw new Error('distance beyond path');
}

function bbox(segLists) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const segs of segLists) {
    for (const s of segs) {
      const n = 4000;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const q = s.kind === 'line'
          ? { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }
          : { x: s.c.x + s.r * Math.cos(s.a0 + s.sweep * t), y: s.c.y + s.r * Math.sin(s.a0 + s.sweep * t) };
        minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
        minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
      }
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

const out = { labels: spec.labels, cutOffsetMm: off, pieces: {} };
for (const [id, def] of Object.entries(spec.pieces)) {
  const { segs, cut, frames } = build(def.ops);
  const length = def.ops.reduce((a, o) => a + o.len, 0);
  const box = bbox([segs, cut]);
  if (box.width > 175 || box.height > 90) throw new Error(`${id}: bbox ${box.width.toFixed(1)} x ${box.height.toFixed(1)} exceeds 175 x 90 mm`);
  out.pieces[id] = {
    name: def.name,
    length,
    notches: def.notches,
    notchPoints: def.notches.map((d) => pointAtDistance(frames, d)),
    path: { segs },
    cutEdge: { segs: cut },
    bbox: box,
  };
}
const target = join(root, 'src', 'fixtures', 'generated.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(out, null, 2) + '\n');
for (const [id, p] of Object.entries(out.pieces)) {
  console.log(`${id}: length ${p.length} mm, notches ${p.notches.join(', ')}, bbox ${p.bbox.width.toFixed(2)} x ${p.bbox.height.toFixed(2)} mm`);
}
