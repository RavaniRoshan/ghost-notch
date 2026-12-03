// Writes the two ORIGINAL sample scans and their answer key. Node standard library only.
// Run from the repo root:  node public/samples/make-samples.mjs
// Ground truth is DEFINED IN MILLIMETRES below (segment lengths and headings), never measured from the pixels.
// Pixels are derived from it: px = (mm - origin) * pxPerMm. Pixel (i, j) covers [i, i+1) x [j, j+1); its centre is (i+0.5, j+0.5).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const MARGIN_MM = 18;
const RULER_MM = 100;
const PAPER = [244, 234, 213];
const INK = [58, 42, 26];
const NOTCH = [170, 30, 50];
const RULER = [20, 20, 20];

/** Piece definitions. Headings are degrees, y down, so +90 points down the page. */
const PIECES = [
  {
    key: 'a',
    file: 'sample-scan-a.png',
    role: 'reference',
    pxPerMm: 5,
    start: [12, 40],
    lengths: [34, 41, 38, 27],
    headings: [-20, -5, 8, 25],
    notchFromStartMm: 62.0,
    startsAt: 'first',
    note: 'Start landmark (dot) is at the LEFT end. Trace left to right: the start is the first point traced.',
  },
  {
    key: 'b',
    file: 'sample-scan-b.png',
    role: 'moving',
    pxPerMm: 8,
    start: [150, 45],
    lengths: [29, 36, 30, 45],
    headings: [190, 168, 186, 162],
    notchFromStartMm: 53.5,
    startsAt: 'last',
    note: 'Start landmark (dot) is at the RIGHT end. Trace left to right: the start is the LAST point traced.',
  },
];

const rad = (d) => (d * Math.PI) / 180;

function vertices(p) {
  const v = [p.start.slice()];
  p.lengths.forEach((len, i) => {
    const [x, y] = v[i];
    v.push([x + len * Math.cos(rad(p.headings[i])), y + len * Math.sin(rad(p.headings[i]))]);
  });
  return v;
}

function pointAtS(p, v, s) {
  let acc = 0;
  for (let i = 0; i < p.lengths.length; i++) {
    if (s <= acc + p.lengths[i] + 1e-12) {
      const t = (s - acc) / p.lengths[i];
      const a = v[i], b = v[i + 1];
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, hx: Math.cos(rad(p.headings[i])), hy: Math.sin(rad(p.headings[i])) };
    }
    acc += p.lengths[i];
  }
  throw new Error('s beyond end');
}

// ---- tiny anti-aliased rasteriser -------------------------------------------------------------
function makeCanvas(w, h) {
  const buf = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) buf.set(PAPER, i * 3);
  return { w, h, buf };
}

function stroke(c, x0, y0, x1, y1, hw, color) {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - hw - 1)), maxX = Math.min(c.w - 1, Math.ceil(Math.max(x0, x1) + hw + 1));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - hw - 1)), maxY = Math.min(c.h - 1, Math.ceil(Math.max(y0, y1) + hw + 1));
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
  for (let j = minY; j <= maxY; j++) {
    for (let i = minX; i <= maxX; i++) {
      const px = i + 0.5, py = j + 0.5;
      const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / l2));
      const d = Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
      const cov = Math.min(1, Math.max(0, hw + 0.5 - d));
      if (cov <= 0) continue;
      const o = (j * c.w + i) * 3;
      for (let k = 0; k < 3; k++) c.buf[o + k] = Math.round(c.buf[o + k] * (1 - cov) + color[k] * cov);
    }
  }
}

function disc(c, cx, cy, r, color) {
  stroke(c, cx, cy, cx, cy, r, color);
}

// ---- CRC32 + PNG ------------------------------------------------------------------------------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let k = n;
    for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1;
    t[n] = k >>> 0;
  }
  return t;
})();
const crc32 = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png(c) {
  const raw = Buffer.alloc((c.w * 3 + 1) * c.h);
  for (let j = 0; j < c.h; j++) {
    raw[j * (c.w * 3 + 1)] = 0;
    Buffer.from(c.buf.buffer, j * c.w * 3, c.w * 3).copy(raw, j * (c.w * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(c.w, 0);
  ihdr.writeUInt32BE(c.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- build ------------------------------------------------------------------------------------
const key = { generatedBy: 'public/samples/make-samples.mjs', pieces: {} };

for (const p of PIECES) {
  const v = vertices(p);
  const total = p.lengths.reduce((a, b) => a + b, 0);
  const xs = v.map((q) => q[0]), ys = v.map((q) => q[1]);
  const minX = Math.min(...xs) - MARGIN_MM, minY = Math.min(...ys) - MARGIN_MM;
  const widthMm = Math.max(Math.max(...xs) + MARGIN_MM - minX, RULER_MM + 2 * MARGIN_MM);
  const rulerY = Math.max(...ys) + MARGIN_MM + 8;
  const heightMm = rulerY + MARGIN_MM - minY;
  const W = Math.ceil(widthMm * p.pxPerMm), H = Math.ceil(heightMm * p.pxPerMm);
  const toPx = (x, y) => [(x - minX) * p.pxPerMm, (y - minY) * p.pxPerMm];
  const c = makeCanvas(W, H);
  const hw = Math.max(1.2, 0.5 * p.pxPerMm * 0.5);

  // dashed stitching line: 4 mm on, 2 mm off, sampled every 0.25 mm
  for (let s = 0; s < total; s += 6) {
    const e = Math.min(total, s + 4);
    for (let t = s; t < e; t += 0.25) {
      const a = pointAtS(p, v, t), b = pointAtS(p, v, Math.min(e, t + 0.25));
      const [ax, ay] = toPx(a.x, a.y), [bx, by] = toPx(b.x, b.y);
      stroke(c, ax, ay, bx, by, hw, INK);
    }
  }
  // start landmark dot
  const [sx, sy] = toPx(...p.start);
  disc(c, sx, sy, 1.6 * p.pxPerMm, INK);
  // notch: a 7 mm tick across the line
  const n = pointAtS(p, v, p.notchFromStartMm);
  const [nx, ny] = toPx(n.x, n.y);
  const ox = -n.hy * 3.5 * p.pxPerMm, oy = n.hx * 3.5 * p.pxPerMm;
  stroke(c, nx - ox, ny - oy, nx + ox, ny + oy, hw * 1.4, NOTCH);
  // ruler: 100 mm bar, ticks every 10 mm, tall ticks at both ends. End tick centres are the scale points.
  const rx0 = MARGIN_MM + minX;
  const [r0x, r0y] = toPx(rx0, rulerY);
  const [r1x] = toPx(rx0 + RULER_MM, rulerY);
  stroke(c, r0x, r0y, r1x, r0y, hw * 0.8, RULER);
  for (let m = 0; m <= RULER_MM; m += 10) {
    const [tx] = toPx(rx0 + m, rulerY);
    const half = (m === 0 || m === RULER_MM ? 4 : m === 50 ? 3 : 2) * p.pxPerMm;
    stroke(c, tx, r0y - half, tx, r0y + half, hw * 0.8, RULER);
  }
  writeFileSync(join(here, p.file), png(c));

  // Trace in the order a maker would click it: always left to right across the image.
  const verts = v.map((q) => toPx(q[0], q[1]));
  const traceOrder = p.startsAt === 'first' ? verts : verts.slice().reverse();
  const notchPx = toPx(n.x, n.y);
  key.pieces[p.key] = {
    file: p.file,
    role: p.role,
    pxPerMm: p.pxPerMm,
    imageSizePx: [W, H],
    startLandmarkNote: p.note,
    startsAt: p.startsAt,
    scalePx: { a: [r0x, r0y], b: [r1x, r0y], knownMm: RULER_MM },
    tracePx: traceOrder,
    notchPx,
    truth: {
      stitchingLengthMm: total,
      notchFromStartMm: p.notchFromStartMm,
      /** distance from the first traced point; what the app stores */
      notchFromFirstTracedPointMm: p.startsAt === 'first' ? p.notchFromStartMm : total - p.notchFromStartMm,
    },
  };
}

const A = key.pieces.a.truth, B = key.pieces.b.truth;
const refIv = [A.notchFromStartMm, A.stitchingLengthMm - A.notchFromStartMm];
const movIv = [B.notchFromStartMm, B.stitchingLengthMm - B.notchFromStartMm];
const residuals = [movIv[0] - refIv[0], movIv[1] - refIv[1]];
key.expected = {
  landmarks: ['Start', 'Match mark', 'End'],
  referencePiece: 'a',
  movingPiece: 'b',
  ease: [0, 0],
  intervalsMm: { reference: refIv, moving: movIv },
  residualsMm: residuals,
  cumOffsetsMm: [residuals[0], residuals[0] + residuals[1]],
  totalResidualMm: B.stitchingLengthMm - A.stitchingLengthMm,
  readout: 'With intent confirmed and tolerance 2 mm: Match mark on piece B is 8.5 mm early, measured from start. Suggested move +8.5 mm toward End (53.5 to 62.0 mm).',
  suggestionDeltaMm: -residuals[0],
};
key.tolerance = {
  residualToleranceMm: 1.5,
  why: 'A careful click lands within about 1.5 px of a vertex or ruler tick. At 5 px/mm (piece A) and 8 px/mm (piece B) one px is 0.2 mm and 0.125 mm; a 1 px error on every point of both traces and both scale ends moves a residual by well under 1.5 mm.',
};
key.howObtained =
  'Constructed, not measured. Each stitching line is four straight segments whose lengths (mm) and headings (degrees) are written in make-samples.mjs, so lengths (140 mm each) and notch distances are exact by construction. The printed ruler is exactly 100 mm at the stated pixels-per-mm. Pixel positions are derived from the millimetre truth. The expected residuals come from this arithmetic, not from Ghost Notch code.';
writeFileSync(join(here, 'sample-pair.json'), JSON.stringify(key, null, 2) + '\n');
console.log('wrote', PIECES.map((p) => p.file).join(', '), 'and sample-pair.json');
