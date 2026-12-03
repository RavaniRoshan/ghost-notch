import { test, expect, type Page } from '@playwright/test';
import { openApp, rows, txt, record, shot, importPair, truth, val } from './helpers';

// Oracle: e2e/make-scans.mjs. Lengths and headings are defined in mm; the images are rendered from them.
// Expected (hand calculation): totals 120 / 120, notch 50 (P) and 44 (Q) from each START, residuals -6 / +6.
const EXP = truth.expectedResidualsMm as [number, number];

// Tolerance derivation. Each click lands within about 0.75 CSS px of the intended point (pointer rounding plus
// the layout box rounding); in the scan that is d_px = 0.75 / displayScale, in mm d = d_px / pxPerMm.
// A residual is a difference of two lengths built from <= 3 traced chords and one projected notch on each piece.
// Worst case per length = (2 per chord end) so bound = 2 * (3 * 2d) ... we report the bound and test against max(bound, 0.5 mm).
const bound = (ds: number, ppmP: number, ppmQ: number) =>
  2 * 3 * 2 * Math.max(0.75 / ds / ppmP, 0.75 / ds / ppmQ);

const pairs: Array<[string, string]> = [['P4', 'Q9'], ['P6', 'Q5']];

for (const [a, b] of pairs) {
  test(`Gate 3/4 independent import ${a}+${b} from a clean context`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1200 });
    await openApp(page);
    const { sa, sb } = await importPair(page, a, b);
    await page.getByTestId('intent-confirmed').check();
    const r = await rows(page);
    const ppmA = truth.images[a].ppm, ppmB = truth.images[b].ppm;
    const worstCaseBoundMm = bound(Math.min(sa.displayScale, sb.displayScale), ppmA, ppmB);
    const tolMm = 0.5; // asserted tolerance, stricter than the worst-case bound recorded alongside
    const info = { a, b, displayScale: [sa.displayScale, sb.displayScale], tolMm, worstCaseBoundMm, got: r, expected: { totals: [120, 120], residual: EXP } };
    record(`import-${a}-${b}`, info);
    expect(await page.getByTestId('estimate-label').first().innerText()).toMatch(/estimate/i);
    expect(Math.abs(r.ref - 120)).toBeLessThanOrEqual(tolMm);
    expect(Math.abs(r.mov - 120)).toBeLessThanOrEqual(tolMm);
    expect(Math.abs(r.residual[0] - EXP[0])).toBeLessThanOrEqual(tolMm);
    expect(Math.abs(r.residual[1] - EXP[1])).toBeLessThanOrEqual(tolMm);
    await shot(page, `import-result-${a}-${b}`);
    // the proposal: move 6 mm toward the End (second piece's mark is 6 early, measured from Start)
    const sug = await txt(page, 'suggestion-text');
    record(`import-${a}-${b}-suggestion`, { sug });
    expect(sug).toMatch(/\b[5-7]\.\d mm/);
  });
}

test('Gate 3 equivalence across resolutions (4/9 vs 6/5 px per mm give the same millimetres)', async ({ browser }) => {
  const out: Array<{ r: Awaited<ReturnType<typeof rows>> }> = [];
  for (const [a, b] of pairs) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1200 } });
    const page = await ctx.newPage();
    await openApp(page);
    await importPair(page, a, b);
    out.push({ r: await rows(page) });
    await ctx.close();
  }
  const [p, q] = out;
  record('resolution-equivalence', out);
  for (const k of [0, 1] as const) expect(Math.abs(p!.r.residual[k] - q!.r.residual[k])).toBeLessThan(1.0);
  expect(Math.abs(p!.r.ref - q!.r.ref)).toBeLessThan(1.0);
  expect(Math.abs(p!.r.mov - q!.r.mov)).toBeLessThan(1.0);
});

test('Gate 3 reversal remaps landmarks and preserves the physical discrepancy', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 });
  await openApp(page);
  await importPair(page, 'P4', 'Q9');
  await page.getByTestId('intent-confirmed').check();
  const fwd = await rows(page);
  const fwdText = await txt(page, 'mismatch-text');
  await page.getByTestId('direction-toggle').click();
  const rev = await rows(page);
  const revText = await txt(page, 'mismatch-text');
  record('reversal', { fwd, rev, fwdText, revText });
  // hand calculation: reversed intervals are End->Match (+6) and Match->Start (-6); cum offset after first = +6 (late, from End)
  expect(Math.abs(rev.residual[0] - fwd.residual[1])).toBeLessThan(0.5);
  expect(Math.abs(rev.residual[1] - fwd.residual[0])).toBeLessThan(0.5);
  expect(Math.abs(rev.residual[0] - 6)).toBeLessThan(1.5);
  expect(revText).toMatch(/late/i);
  expect(revText).toMatch(/measured from end/i);
  expect(fwdText).toMatch(/early/i);
  expect(Math.abs(rev.ref - fwd.ref)).toBeLessThan(0.01);
  await page.getByTestId('direction-toggle').click();
  expect((await rows(page)).residual).toEqual(fwd.residual);
});

test('Gate 3 resizing the display never changes physical numbers (sample and import)', async ({ page }) => {
  await openApp(page);
  const base = await rows(page);
  const seen: unknown[] = [];
  for (const [w, h] of [[360, 740], [768, 1024], [1366, 768], [1920, 1080], [500, 900]]) {
    await page.setViewportSize({ width: w!, height: h! });
    await page.waitForTimeout(150);
    const r = await rows(page);
    seen.push({ w, h, r });
    expect(r).toEqual(base);
    expect(await val(page, 'offset-0')).toBe(12);
  }
  record('resize-sample', seen);
  await page.setViewportSize({ width: 1600, height: 1200 });
  await importPair(page, 'P4', 'Q9');
  const imp = await rows(page);
  for (const [w, h] of [[360, 740], [1024, 700], [1600, 1200]]) {
    await page.setViewportSize({ width: w!, height: h! });
    await page.waitForTimeout(150);
    expect(await rows(page)).toEqual(imp);
  }
});

const _unused: Page | null = null; void _unused;
