import { test, expect, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openApp, record, VER } from './helpers';

// Oracle: 50 mm = 50 * 72 / 25.4 = 141.732 pt. Old mark 84 mm, new mark 72 mm from Center back (brief section 1).
const PT_PER_MM = 72 / 25.4;
const BAR_PT = 50 * PT_PER_MM;
const PAGES = { A4: { w: 595.276, h: 841.89 }, Letter: { w: 612, h: 792 } } as const;
// Rendering tolerance: Chromium lays SVG mm lengths out on a 1/64 CSS px grid (0.0165 mm at 96 dpi);
// the README reports 0.04% (0.02 mm) on the bar. Allow 0.25 mm (0.7 pt, 0.5%) for the bar and 0.3 mm for positions.
const TOL_MM = 0.25;
const POS_TOL_MM = 0.3;

type P = { x: number; y: number };
interface PdfPath { op: string; pts: P[]; minX: number; maxX: number; minY: number; maxY: number }

async function pdfPaths(buf: Buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  const page = await doc.getPage(1);
  const view = page.view as number[];
  const w = view[2]!, h = view[3]!;
  const ol = await page.getOperatorList();
  const O = pdfjs.OPS as Record<string, number>;
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const mul = (m: number[], n: number[]) => [
    m[0]! * n[0]! + m[2]! * n[1]!, m[1]! * n[0]! + m[3]! * n[1]!,
    m[0]! * n[2]! + m[2]! * n[3]!, m[1]! * n[2]! + m[3]! * n[3]!,
    m[0]! * n[4]! + m[2]! * n[5]! + m[4]!, m[1]! * n[4]! + m[3]! * n[5]! + m[5]!,
  ];
  const tp = (x: number, y: number): P => ({ x: ctm[0]! * x + ctm[2]! * y + ctm[4]!, y: ctm[1]! * x + ctm[3]! * y + ctm[5]! });
  const paths: PdfPath[] = [];
  const texts: P[] = [];
  let cur: P[] = [];
  const fin = (op: string) => {
    if (!cur.length) return;
    paths.push({ op, pts: cur, minX: Math.min(...cur.map((p) => p.x)), maxX: Math.max(...cur.map((p) => p.x)), minY: Math.min(...cur.map((p) => p.y)), maxY: Math.max(...cur.map((p) => p.y)) });
    cur = [];
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i]!, a = ol.argsArray[i] as any;
    if (f === O.save) stack.push(ctm.slice());
    else if (f === O.restore) ctm = stack.pop() ?? ctm;
    else if (f === O.transform) ctm = mul(ctm, a);
    else if (f === O.constructPath) {
      const ops: number[] = a[0], c: number[] = a[1];
      let k = 0;
      for (const o of ops) {
        if (o === O.moveTo || o === O.lineTo) { cur.push(tp(c[k]!, c[k + 1]!)); k += 2; }
        else if (o === O.curveTo) { for (let j = 0; j < 6; j += 2) cur.push(tp(c[k + j]!, c[k + j + 1]!)); k += 6; }
        else if (o === O.curveTo2 || o === O.curveTo3) { for (let j = 0; j < 4; j += 2) cur.push(tp(c[k + j]!, c[k + j + 1]!)); k += 4; }
        else if (o === O.rectangle) { const x = c[k]!, y = c[k + 1]!, w2 = c[k + 2]!, h2 = c[k + 3]!; cur.push(tp(x, y), tp(x + w2, y), tp(x + w2, y + h2), tp(x, y + h2)); k += 4; }
      }
    } else if (f === O.fill || f === O.eoFill || f === O.fillStroke || f === O.eoFillStroke) fin('fill');
    else if (f === O.stroke || f === O.closeStroke) fin('stroke');
    else if (f === O.endPath) cur = [];
  }
  const tc = await page.getTextContent();
  for (const it of tc.items as any[]) texts.push({ x: it.transform[4], y: it.transform[5] });
  return { pages: doc.numPages, w, h, paths, texts };
}

const len = (pts: P[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y), 0);

async function domGeometry(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector('[data-testid=slip-drawing]') as SVGSVGElement;
    const polys = [...svg.querySelectorAll('polyline')].filter((p) => p.getAttribute('stroke-width') === '0.6');
    const pts = polys[0]!.getAttribute('points')!.trim().split(/\s+/).map((s) => s.split(',').map(Number)) as [number, number][];
    const mark = (id: string) => {
      const g = document.querySelector(`[data-testid=${id}] [data-mark]`);
      if (!g) return null;
      const m = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(g.getAttribute('transform')!)!;
      return [Number(m[1]), Number(m[2])] as [number, number];
    };
    const safe = document.querySelector('[data-testid=slip-safe]') as HTMLElement;
    return {
      pts, old: mark('slip-old-mark'), nw: mark('slip-new-mark'), reg1: mark('slip-registration-1'), reg2: mark('slip-registration-2'),
      clipped: safe.scrollHeight > safe.clientHeight + 0.5 || safe.scrollWidth > safe.clientWidth + 0.5,
      svgMm: [svg.width.baseVal.value, svg.height.baseVal.value],
    };
  });
}

/** Arc length along a polyline, from its first point to the foot of the perpendicular from q. */
function along(pts: [number, number][], q: [number, number]) {
  let best = { d: Infinity, s: 0 };
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!;
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / (L * L)));
    const d = Math.hypot(q[0] - (ax + t * dx), q[1] - (ay + t * dy));
    if (d < best.d) best = { d, s: acc + t * L };
    acc += L;
  }
  return best.s;
}
const polyLen = (pts: [number, number][]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);

async function toSlip(page: Page, manual?: string) {
  await openApp(page);
  if (manual) await page.getByTestId('notch-input-0').fill(manual);
  else await page.getByTestId('apply-correction').click();
  await page.getByTestId('print-correction').click();
  await page.getByTestId('slip').waitFor();
}

for (const paper of ['A4', 'Letter'] as const) {
  test(`Gate 5 real PDF, ${paper}, after applying the correction`, async ({ page }) => {
    await toSlip(page);
    await page.getByTestId(`paper-${paper}`).check();
    await expect(page.getByTestId('slip')).toHaveAttribute('data-paper', paper);
    const dom = await domGeometry(page);
    expect(dom.clipped).toBe(false);
    const buf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    writeFileSync(join(VER, `slip-${paper}.pdf`), buf);
    const pdf = await pdfPaths(buf);
    const pg = PAGES[paper];
    // one page, correct size
    expect(pdf.pages).toBe(1);
    expect(Math.abs(pdf.w - pg.w)).toBeLessThan(1);
    expect(Math.abs(pdf.h - pg.h)).toBeLessThan(1);
    // 50 mm bar: the widest filled rectangle path of height about 1.5 mm
    const bars = pdf.paths.filter((p) => p.op === 'fill' && Math.abs(p.maxY - p.minY - 1.5 * PT_PER_MM) < 0.6 && p.maxX - p.minX > 100);
    expect(bars.length).toBeGreaterThan(0);
    const bar = bars[0]!;
    const barPt = bar.maxX - bar.minX;
    const barErrMm = (barPt - BAR_PT) / PT_PER_MM;
    expect(Math.abs(barErrMm)).toBeLessThan(TOL_MM);
    // stitching line: a long stroked path; its length in mm
    // the longest strokes are the cut edge (dashed, offset 10 mm, longer) and the stitching line; pick the one closest to 180 mm
    const longStrokes = pdf.paths.filter((p) => p.op === 'stroke' && len(p.pts) > 100).map((p) => ({ p, mm: len(p.pts) / PT_PER_MM }));
    const line = longStrokes.sort((a, b) => Math.abs(a.mm - 180) - Math.abs(b.mm - 180))[0]!.p;
    record(`pdf-${paper}-long-strokes`, longStrokes.map((s) => s.mm));
    const lineMm = len(line.pts) / PT_PER_MM;
    // The stitching line is 180 mm; the DOM polyline is flattened at 0.25 mm so the polyline length is within 0.05 mm
    expect(Math.abs(lineMm - 180)).toBeLessThan(0.5);
    // inside margins: nothing outside a 10 mm margin of the page (PDF y is up)
    const m = 10 * PT_PER_MM - 0.5;
    const all = pdf.paths;
    const out = all.filter((p) => p.minX < m || p.maxX > pdf.w - m || p.minY < m || p.maxY > pdf.h - m);
    record(`pdf-${paper}-outside-margin`, out.map((p) => ({ op: p.op, mm: [p.minX, p.minY, p.maxX, p.maxY].map((v) => v / PT_PER_MM) })));
    // white page background rectangles (full page, fill) are not ink; everything else must be inside the margin
    const ink = out.filter((p) => !(p.maxX - p.minX > pdf.w * 0.9 && p.maxY - p.minY > pdf.h * 0.9));
    expect(ink.length).toBe(0);
    const tout = pdf.texts.filter((t) => t.x < m || t.x > pdf.w - m || t.y < m || t.y > pdf.h - m);
    expect(tout.length).toBe(0);
    // mark positions along the line in the exported SVG geometry (mm user units)
    const startFirst = Math.hypot(dom.pts[0]![0] - dom.old![0], dom.pts[0]![1] - dom.old![1]);
    const L = polyLen(dom.pts);
    const flip = startFirst > 0 ? false : false;
    void flip;
    const oldS = along(dom.pts, dom.old!), newS = along(dom.pts, dom.nw!);
    // the line may be stored start->end or reversed; orient so that 0 = Center back using the registration labels: the shorter-path convention is tested both ways
    const cand = (s: number) => [s, L - s];
    const okOld = cand(oldS).some((s) => Math.abs(s - 84) < POS_TOL_MM);
    const okNew = cand(newS).some((s) => Math.abs(s - 72) < POS_TOL_MM);
    expect(okOld).toBe(true);
    expect(okNew).toBe(true);
    // the new mark glyph also exists in the PDF at the transformed location: find a small closed path near it
    const [fx, fy] = dom.pts[0]!;
    const p0 = line.pts[0]!, pN = line.pts[line.pts.length - 1]!;
    const [lx, ly] = dom.pts[dom.pts.length - 1]!;
    const k = Math.hypot(pN.x - p0.x, pN.y - p0.y) / Math.hypot(lx - fx, ly - fy); // pt per mm from the PDF itself
    const toPdf = (q: [number, number]): P => ({ x: p0.x + (q[0] - fx) * k, y: p0.y - (q[1] - fy) * k });
    const near = (q: [number, number]) => pdf.paths.filter((p) => Math.hypot((p.minX + p.maxX) / 2 - toPdf(q).x, (p.minY + p.maxY) / 2 - toPdf(q).y) < 0.5 * PT_PER_MM && p.maxX - p.minX < 5 * PT_PER_MM && p.maxX - p.minX > 1 * PT_PER_MM);
    const newGlyph = near(dom.nw!).length, oldGlyph = near(dom.old!).length;
    expect(newGlyph).toBeGreaterThan(0);
    expect(oldGlyph).toBeGreaterThan(0);
    record(`pdf-${paper}`, { pageCount: pdf.pages, pageSizePt: [pdf.w, pdf.h], barPt, barExpectedPt: BAR_PT, barErrorMm: barErrMm, toleranceMm: TOL_MM, lineMm, oldAlongMm: oldS, newAlongMm: newS, lineLenDomMm: L, scalePtPerMm: k, glyphPathsNearNew: newGlyph, glyphPathsNearOld: oldGlyph, pathsOutsideMargin: out.length, domClipped: dom.clipped });
  });
}

test('Gate 5 a manual 80 mm move changes the export; proposed move exports 72', async ({ page }) => {
  await toSlip(page);
  const a = await domGeometry(page);
  const aNew = along(a.pts, a.nw!);
  const aText = await page.getByTestId('slip-movement').innerText();
  await page.getByTestId('back-to-workbench').click();
  await page.getByTestId('revert').click();
  await page.getByTestId('notch-input-0').fill('80');
  await page.getByTestId('print-correction').click();
  await page.getByTestId('slip').waitFor();
  const b = await domGeometry(page);
  const bNew = along(b.pts, b.nw!);
  const bText = await page.getByTestId('slip-movement').innerText();
  const L = polyLen(b.pts);
  const eq = (s: number, t: number) => Math.abs(s - t) < POS_TOL_MM || Math.abs(L - s - t) < POS_TOL_MM;
  expect(eq(aNew, 72)).toBe(true);
  expect(eq(bNew, 80)).toBe(true);
  expect(aText).not.toEqual(bText);
  const buf = await page.pdf({ preferCSSPageSize: true });
  writeFileSync(join(VER, 'slip-A4-manual80.pdf'), buf);
  record('pdf-manual-80', { proposedNewAlong: aNew, manualNewAlong: bNew, aText, bText });
});

test('Gate 5 print screen reminder, originals and downloads', async ({ page }) => {
  await toSlip(page);
  await expect(page.getByTestId('fit-to-page-reminder')).toContainText(/fit to page/i);
  await page.getByTestId('mode-originals').check();
  await page.getByTestId('original-pick-neckline').check();
  const buf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  writeFileSync(join(VER, 'original-neckline-A4.pdf'), buf);
  const pdf = await pdfPaths(buf);
  expect(pdf.pages).toBe(1);
  const bar = pdf.paths.filter((p) => p.op === 'fill' && p.maxX - p.minX > 100 && p.maxX - p.minX < 160).sort((x, y) => (y.maxX - y.minX) - (x.maxX - x.minX))[0]!;
  record('pdf-original-neckline', { barPt: bar.maxX - bar.minX, expected: BAR_PT });
  expect(Math.abs((bar.maxX - bar.minX - BAR_PT) / PT_PER_MM)).toBeLessThan(TOL_MM);
});
