// Verifier's own scan generator. Node stdlib only. Not derived from the app or from public/samples.
// Ground truth is defined in millimetres (segment length + heading), then rendered at a chosen px/mm.
// Run: node e2e/make-scans.mjs   -> evidence/verification/scans/*.png and truth.json
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'evidence', 'verification', 'scans');
mkdirSync(OUT, { recursive: true });

// Piece P: runs mostly downward (heading ~ +90 deg in a y-down frame). Its start dot is at the LAST traced end
// (we trace top to bottom, the start landmark is at the bottom).  Total 120 mm, notch 50 mm from the START.
// Piece Q: rotated about 35 deg, start dot at the FIRST traced end. Total 120 mm, notch 44 mm from the START.
// Hand calculation: residual interval 1 = 44 - 50 = -6 ; interval 2 = (120-44) - (120-50) = 76 - 70 = +6.
export const PIECES = {
  P: {
    // traced top -> bottom; physical start landmark is the bottom end (startsAt = 'last')
    lengthsTopToBottom: [30, 30, 30, 30],
    headings: [80, 100, 70, 95],
    startAtLast: true,
    notchFromStart: 50,
    rulerDir: 0, // ruler horizontal
  },
  Q: {
    lengthsTopToBottom: [20, 35, 35, 30], // start -> end order (startAtLast false)
    headings: [25, 50, 20, 45],
    startAtLast: false,
    notchFromStart: 44,
    rulerDir: 35,
  },
};
const RULER_MM = 150;
const MARGIN = 12;
const rad = (d) => (d * Math.PI) / 180;

function build(name, spec) {
  // vertices in traced order, mm, local frame
  const v = [{ x: 0, y: 0 }];
  spec.lengthsTopToBottom.forEach((L, i) => {
    const p = v[i];
    v.push({ x: p.x + L * Math.cos(rad(spec.headings[i])), y: p.y + L * Math.sin(rad(spec.headings[i])) });
  });
  const segs = spec.lengthsTopToBottom;
  const total = segs.reduce((a, b) => a + b, 0);
  // notch location: distance from START landmark. Convert to distance along traced order.
  const sTraced = spec.startAtLast ? total - spec.notchFromStart : spec.notchFromStart;
  let acc = 0, notch = null;
  for (let i = 0; i < segs.length; i++) {
    if (sTraced <= acc + segs[i] + 1e-12) {
      const t = (sTraced - acc) / segs[i];
      notch = { x: v[i].x + t * (v[i + 1].x - v[i].x), y: v[i].y + t * (v[i + 1].y - v[i].y), seg: i };
      break;
    }
    acc += segs[i];
  }
  const dir = { x: Math.cos(rad(spec.headings[notch.seg])), y: Math.sin(rad(spec.headings[notch.seg])) };
  const nrm = { x: -dir.y, y: dir.x };
  const startPt = spec.startAtLast ? v[v.length - 1] : v[0];
  // ruler 30 mm clear of the line's bounding box (perpendicular to rulerDir side: below-left)
  const xs = v.map((p) => p.x), ys = v.map((p) => p.y);
  const rd = { x: Math.cos(rad(spec.rulerDir)), y: Math.sin(rad(spec.rulerDir)) };
  const r0 = spec.rulerDir === 0
    ? { x: Math.min(...xs) - 10, y: Math.max(...ys) + 30 }
    : { x: Math.min(...xs) - 60, y: Math.max(...ys) + 5 };
  const r1 = { x: r0.x + RULER_MM * rd.x, y: r0.y + RULER_MM * rd.y };
  return { name, v, total, notch, nrm, startPt, ruler: [r0, r1], rd };
}

function render(b, ppm, file) {
  const all = [...b.v, b.ruler[0], b.ruler[1]];
  // ruler end ticks extend 4 mm perpendicular
  const rn = { x: -b.rd.y, y: b.rd.x };
  for (const r of b.ruler) { all.push({ x: r.x + 4 * rn.x, y: r.y + 4 * rn.y }, { x: r.x - 4 * rn.x, y: r.y - 4 * rn.y }); }
  all.push({ x: b.notch.x + 5 * b.nrm.x, y: b.notch.y + 5 * b.nrm.y }, { x: b.notch.x - 5 * b.nrm.x, y: b.notch.y - 5 * b.nrm.y });
  const minX = Math.min(...all.map((p) => p.x)) - MARGIN, minY = Math.min(...all.map((p) => p.y)) - MARGIN;
  const maxX = Math.max(...all.map((p) => p.x)) + MARGIN, maxY = Math.max(...all.map((p) => p.y)) + MARGIN;
  const W = Math.ceil((maxX - minX) * ppm), H = Math.ceil((maxY - minY) * ppm);
  const toPx = (p) => ({ x: (p.x - minX) * ppm, y: (p.y - minY) * ppm });
  const px = new Uint8Array(W * H * 3).fill(250);
  const put = (x, y, c) => { const o = (y * W + x) * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; };
  const segDist = (qx, qy, a, c) => {
    const dx = c.x - a.x, dy = c.y - a.y;
    const t = Math.max(0, Math.min(1, ((qx - a.x) * dx + (qy - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(qx - (a.x + t * dx), qy - (a.y + t * dy));
  };
  const draw = (a, c, halfMm, col) => {
    const A = toPx(a), C = toPx(c), hp = halfMm * ppm + 0.5;
    const x0 = Math.max(0, Math.floor(Math.min(A.x, C.x) - hp - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(A.x, C.x) + hp + 1));
    const y0 = Math.max(0, Math.floor(Math.min(A.y, C.y) - hp - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(A.y, C.y) + hp + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (segDist(x + 0.5, y + 0.5, A, C) <= hp) put(x, y, col);
  };
  for (let i = 0; i < b.v.length - 1; i++) draw(b.v[i], b.v[i + 1], 0.35, [20, 20, 20]);
  // notch tick (red), 10 mm long across the line
  draw({ x: b.notch.x + 5 * b.nrm.x, y: b.notch.y + 5 * b.nrm.y }, { x: b.notch.x - 5 * b.nrm.x, y: b.notch.y - 5 * b.nrm.y }, 0.3, [200, 30, 30]);
  // ruler: thin line, tall end ticks, minor ticks every 10 mm
  draw(b.ruler[0], b.ruler[1], 0.12, [0, 0, 0]);
  for (let k = 0; k <= RULER_MM; k += 10) {
    const c = { x: b.ruler[0].x + k * b.rd.x, y: b.ruler[0].y + k * b.rd.y };
    const h = k === 0 || k === RULER_MM ? 4 : 1.5;
    draw({ x: c.x + h * rn.x, y: c.y + h * rn.y }, { x: c.x - h * rn.x, y: c.y - h * rn.y }, 0.15, [0, 0, 0]);
  }
  // start dot (filled disc r = 1.6 mm)
  const S = toPx(b.startPt), rr = 1.6 * ppm;
  for (let y = Math.floor(S.y - rr - 1); y <= Math.ceil(S.y + rr + 1); y++) for (let x = Math.floor(S.x - rr - 1); x <= Math.ceil(S.x + rr + 1); x++) {
    if (x >= 0 && y >= 0 && x < W && y < H && Math.hypot(x + 0.5 - S.x, y + 0.5 - S.y) <= rr) put(x, y, [20, 20, 20]);
  }
  writeFileSync(join(OUT, file), png(W, H, px));
  return {
    file, ppm, sizePx: [W, H],
    scalePx: { a: toPx(b.ruler[0]), b: toPx(b.ruler[1]) },
    tracePx: b.v.map(toPx), notchPx: toPx(b.notch), startPx: S,
  };
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(W, H, rgb) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; Buffer.from(rgb.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const P = build('P', PIECES.P), Q = build('Q', PIECES.Q);
const truth = {
  note: 'Constructed from lengths (mm) and headings. Rulers are exactly 150 mm between their tall end ticks.',
  rulerMm: RULER_MM,
  totals: { P: P.total, Q: Q.total },
  notchFromStartMm: { P: PIECES.P.notchFromStart, Q: PIECES.Q.notchFromStart },
  expectedResidualsMm: [PIECES.Q.notchFromStart - PIECES.P.notchFromStart, (Q.total - PIECES.Q.notchFromStart) - (P.total - PIECES.P.notchFromStart)],
  startsAt: { P: 'last', Q: 'first' },
  images: {
    'P4': { piece: 'P', ...render(P, 4, 'verif-P-4ppmm.png') },
    'P6': { piece: 'P', ...render(P, 6, 'verif-P-6ppmm.png') },
    'Q5': { piece: 'Q', ...render(Q, 5, 'verif-Q-5ppmm.png') },
    'Q9': { piece: 'Q', ...render(Q, 9, 'verif-Q-9ppmm.png') },
  },
};
writeFileSync(join(OUT, 'truth.json'), JSON.stringify(truth, null, 1));
console.log('wrote', Object.keys(truth.images).join(','), 'residuals', truth.expectedResidualsMm);
