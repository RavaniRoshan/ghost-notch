import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { openApp, rows, txt, record, shot, truth, VER } from './helpers';

const consoleErrors: string[] = [];
function watch(page: Page, label: string) {
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`${label} ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`${label} pageerror: ${e.message}`));
  page.on('requestfailed', (r) => consoleErrors.push(`${label} requestfailed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) consoleErrors.push(`${label} http ${r.status()} ${r.url()}`); });
}
test.afterAll(() => { record('console-errors-fix1', { count: consoleErrors.length, entries: consoleErrors }); });

const VIEWPORTS = [{ width: 360, height: 740 }, { width: 1280, height: 720 }, { width: 1366, height: 768 }];

for (const vp of VIEWPORTS) {
  test(`D1 interval table readable without horizontal scroll at ${vp.width}x${vp.height}`, async ({ page }) => {
    watch(page, `d1-${vp.width}`);
    await page.setViewportSize(vp);
    await openApp(page);
    const m = await page.evaluate(() => {
      const out: Record<string, unknown> = {};
      for (const id of ['residual-0', 'residual-1', 'offset-0', 'offset-1', 'total-residual']) {
        const el = document.querySelector(`[data-testid=${id}]`) as HTMLElement | null;
        if (!el) { out[id] = null; continue; }
        const r = el.getBoundingClientRect();
        let scrolling = false;
        for (let p: HTMLElement | null = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX;
          if (p.scrollWidth > p.clientWidth + 1 && ox !== 'visible') scrolling = true;
        }
        const vis = getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none' && r.width > 0;
        out[id] = { left: r.left, right: r.right, insideViewport: r.left >= 0 && r.right <= innerWidth, visible: vis, inScrollingAncestor: scrolling, text: el.textContent };
      }
      out.pageScrollsHorizontally = document.documentElement.scrollWidth > innerWidth + 1;
      return out;
    });
    record(`d1-${vp.width}`, m);
    for (const id of ['residual-0', 'residual-1', 'offset-0', 'offset-1']) {
      const c = m[id] as { insideViewport: boolean; visible: boolean; inScrollingAncestor: boolean; text: string };
      expect(c, id).not.toBeNull();
      expect(c.visible, id + ' visible').toBe(true);
      expect(c.insideViewport, id + ' in viewport').toBe(true);
      expect(c.inScrollingAncestor, id + ' needs scroll').toBe(false);
    }
    expect(m.pageScrollsHorizontally).toBe(false);
    expect(await txt(page, 'residual-0')).toMatch(/12\.0/);
    expect(await txt(page, 'residual-1')).toMatch(/12\.0/);
    await page.getByTestId('interval-table').scrollIntoViewIfNeeded();
    await shot(page, `d1-interval-table-${vp.width}`);
  });

  test(`D2 opening frame shows both marks and the 12 mm gap at ${vp.width}x${vp.height}`, async ({ page }) => {
    watch(page, `d2-${vp.width}`);
    await page.setViewportSize(vp);
    await openApp(page);
    await page.waitForTimeout(400);
    expect(await txt(page, 'playhead-value')).toBe('72.0 mm'); // static result on open
    await expect(page.getByTestId('dimension-label')).toBeVisible();
    expect(await txt(page, 'dimension-label')).toMatch(/12\.0 mm late/);
    await expect(page.getByTestId('dimension-line')).toBeVisible();
    const g = await page.evaluate(() => {
      const fig = (document.querySelector('[data-testid=figure]') as HTMLElement).getBoundingClientRect();
      const labels = [...document.querySelectorAll('[data-testid=figure] .wb-lbl, [data-testid=dimension-label]')] as HTMLElement[];
      const marks = [...document.querySelectorAll('[data-testid=figure] [data-mark]')].map((e) => ({ kind: e.getAttribute('data-mark'), r: e.getBoundingClientRect() }));
      return {
        fig: { l: fig.left, r: fig.right, t: fig.top, b: fig.bottom },
        labels: labels.map((l) => { const r = l.getBoundingClientRect(); return { text: l.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom, inside: r.left >= fig.left - 1 && r.right <= fig.right + 1 && r.top >= fig.top - 1 && r.bottom <= fig.bottom + 1 }; }),
        marks: marks.map((m) => ({ kind: m.kind, w: m.r.width, h: m.r.height, inside: m.r.left >= fig.left - 1 && m.r.right <= fig.right + 1 })),
      };
    });
    record(`d2-${vp.width}`, g);
    const texts = g.labels.map((l) => l.text).join(' | ');
    for (const want of [/Center back/, /Front/, /Shoulder/, /12\.0 mm late/]) expect(texts).toMatch(want);
    for (const l of g.labels) expect(l.inside, `label "${l.text}" inside figure`).toBe(true);
    const kinds = g.marks.map((m) => m.kind);
    expect(kinds).toContain('reference'); expect(kinds).toContain('old'); expect(kinds).toContain('new');
    await shot(page, `d2-opening-frame-${vp.width}`);
    if (vp.width === 1280) {
      await page.screenshot({ path: join(VER, 'screenshots', 'mismatch-thumbnail-1280x720.png') });
    }
    // Walk the seam still animates from 0
    await page.getByTestId('walk-the-seam').click();
    await page.waitForTimeout(150);
    const mid = await txt(page, 'playhead-value');
    expect(mid).not.toBe('72.0 mm');
  });
}

test('D3 scale and trace errors are inline, Open is disabled with a reason, and recovery works', async ({ page }) => {
  watch(page, 'd3');
  await page.setViewportSize({ width: 1600, height: 1200 });
  await openApp(page);
  await page.getByTestId('check-my-pattern').click();
  const open = page.getByTestId('import-open-workbench');
  const seen: Record<string, unknown> = {};
  const err = async (id: string) => ((await page.getByTestId(id).count()) ? (await page.getByTestId(id).innerText()).replace(/\s+/g, ' ') : null);
  // nothing entered yet: no error shown, Open disabled with a reason
  seen.initialScaleError = await err('scale-error-a');
  expect(seen.initialScaleError).toBeNull();
  await expect(open).toBeDisabled();
  seen.initialReason = await err('open-disabled-reason');
  expect(seen.initialReason).toBeTruthy();
  // unsupported and corrupt files
  const bad = join(VER, 'scans', 'not-an-image.pdf');
  writeFileSync(bad, '%PDF-1.4 fake');
  const fake = join(VER, 'scans', 'corrupt.png');
  writeFileSync(fake, 'not really a png');
  await page.getByTestId('import-file-a').setInputFiles(bad);
  await page.waitForTimeout(400);
  seen.unsupported = await err('import-error');
  expect(seen.unsupported).toMatch(/not a JPG or PNG/);
  await page.getByTestId('import-file-a').setInputFiles(fake);
  await page.waitForTimeout(400);
  seen.corrupt = await err('import-error');
  expect(seen.corrupt).toMatch(/could not be read/);
  // recovery: a good file
  const t = truth.images['P4'];
  await page.getByTestId('import-file-a').setInputFiles(join(VER, 'scans', t.file));
  const img = page.getByAltText(/Scan of/).first();
  await img.waitFor();
  await page.waitForTimeout(400);
  seen.afterGoodFile = await err('import-error');
  expect(seen.afterGoodFile).toBeNull();
  const click = async (p: { x: number; y: number }) => {
    const b = (await img.boundingBox())!;
    await page.mouse.click(b.x + (p.x / t.sizePx[0]) * b.width, b.y + (p.y / t.sizePx[1]) * b.height);
    await page.waitForTimeout(100);
  };
  // out of bounds click
  await page.getByTestId('tool-scale-a').click();
  const b = (await img.boundingBox())!;
  const stage = (await page.getByTestId('trace-canvas-a').boundingBox())!;
  await page.mouse.click(Math.min(stage.x + stage.width - 3, b.x + b.width + 6) > b.x + b.width ? b.x + b.width + 6 : stage.x + 2, stage.y + 2);
  seen.outOfBounds = await err('import-error');
  expect(seen.outOfBounds).toMatch(/outside the image/);
  // scale: a typed distance with no points, then 0 and -5, then one point, then valid
  await page.getByTestId('scale-mm-a').fill('150');
  seen.mmOnly = await err('scale-error-a');
  expect(seen.mmOnly).toBeTruthy();
  await click(t.scalePx.a);
  seen.onePoint = await err('scale-error-a');
  expect(seen.onePoint).toBeTruthy();
  await click(t.scalePx.b);
  seen.validScale = await err('scale-error-a');
  expect(seen.validScale).toBeNull();
  await page.getByTestId('scale-mm-a').fill('0');
  seen.zeroMm = await err('scale-error-a');
  expect(seen.zeroMm).toMatch(/above 0/);
  await expect(page.getByTestId('scale-mm-a')).toHaveAttribute('aria-invalid', 'true');
  await page.getByTestId('scale-mm-a').fill('-5');
  seen.negMm = await err('scale-error-a');
  expect(seen.negMm).toBeTruthy();
  await expect(open).toBeDisabled();
  seen.reasonWithBadScale = await err('open-disabled-reason');
  await page.getByTestId('scale-mm-a').fill('150');
  expect(await err('scale-error-a')).toBeNull();
  // notch before any trace; too few trace points
  await page.getByTestId('place-notch-a').click();
  await click(t.tracePx[2]);
  seen.notchBeforeTrace = (await err('import-error')) ?? (await err('open-disabled-reason'));
  await page.getByTestId('tool-trace-a').click();
  await click(t.tracePx[0]);
  seen.oneTracePoint = await err('open-disabled-reason');
  expect(String(seen.oneTracePoint)).toMatch(/trace/i);
  await expect(open).toBeDisabled();
  // complete the trace, then a notch far from the line, then a notch at the end of the line (keyboard nudge)
  for (const p of t.tracePx.slice(1)) await click(p);
  await page.getByTestId('place-notch-a').click();
  await click({ x: 600, y: 300 });
  seen.notchFar = await err('import-error');
  expect(seen.notchFar).toMatch(/within 3 mm/);
  const e = t.tracePx[4], s = t.tracePx[3];
  const L = Math.hypot(e.x - s.x, e.y - s.y), back = (10 * t.ppm) / L;
  await click({ x: e.x + (s.x - e.x) * back, y: e.y + (s.y - e.y) * back });
  await page.getByTestId('notch-marker-a').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowDown');
  seen.notchAtEnd = await err('import-error');
  expect(seen.notchAtEnd).toMatch(/end of the line/);
  // piece B still missing: Open stays disabled with a reason about the second piece
  await expect(open).toBeDisabled();
  seen.reasonSecondPiece = await err('open-disabled-reason');
  record('d3-import-errors', seen);
  await shot(page, 'd3-import-errors');
  // full recovery: finish piece A and B, Open becomes enabled
  await page.getByTestId('place-notch-a').click();
  await click(t.notchPx);
  await page.getByTestId('starts-at-a').selectOption(truth.startsAt.P);
  const tb = truth.images['Q9'];
  await page.getByTestId('import-file-b').setInputFiles(join(VER, 'scans', tb.file));
  const imgB = page.getByAltText(/Scan of/).nth(1);
  await imgB.waitFor();
  await page.waitForTimeout(400);
  const clickB = async (p: { x: number; y: number }) => {
    await imgB.scrollIntoViewIfNeeded();
    const bb = (await imgB.boundingBox())!;
    await page.mouse.click(bb.x + (p.x / tb.sizePx[0]) * bb.width, bb.y + (p.y / tb.sizePx[1]) * bb.height);
    await page.waitForTimeout(80);
  };
  await page.getByTestId('tool-scale-b').click();
  await clickB(tb.scalePx.a); await clickB(tb.scalePx.b);
  await page.getByTestId('scale-mm-b').fill('150');
  await page.getByTestId('tool-trace-b').click();
  for (const p of tb.tracePx) await clickB(p);
  await page.getByTestId('place-notch-b').click();
  await clickB(tb.notchPx);
  await page.getByTestId('starts-at-b').selectOption(truth.startsAt.Q);
  await expect(open).toBeDisabled(); // start landmark not yet confirmed
  await page.getByTestId('confirm-start').check();
  await expect(open).toBeEnabled();
  await open.click();
  await page.getByTestId('walk-the-seam').waitFor();
  const r = await rows(page);
  expect(Math.abs(r.residual[0] + 6)).toBeLessThan(0.5);
  expect(Math.abs(r.residual[1] - 6)).toBeLessThan(0.5);
});

test('Gate 2 exact brief case through the example picker (+6 ease on +6 excess)', async ({ page }) => {
  watch(page, 'g2');
  await openApp(page);
  const pick = page.getByTestId('example-select');
  await pick.selectOption('ease');
  // oracle: collar 186 mm, mark at 78; reference marks at 72, total 180. Intervals 72 vs 78 (+6), 108 vs 108 (0).
  const base = await rows(page);
  record('g2-ease-loaded', base);
  expect(await page.getByTestId('ease-input-0').inputValue()).toBe('6');
  expect(base.residual).toEqual([0, 0]);
  expect(base.ref).toBe(180);
  expect(base.mov).toBe(186);
  expect(base.verdict).toBe('match');
  // clearing the intent confirmation changes the verdict
  await page.getByTestId('intent-confirmed').uncheck();
  const unconfirmed = await rows(page);
  record('g2-ease-unconfirmed', unconfirmed);
  // Residuals are zero, so there is no difference to call an observation: verdict stays match (design per CONTRACT section 2).
  expect(unconfirmed.residual).toEqual([0, 0]);
  expect(unconfirmed.verdict).toBe('match');
  await page.getByTestId('intent-confirmed').check();
  expect((await rows(page)).verdict).toBe('match');
  // clearing the ease leaves a +6 residual and a refusal (totals differ by 6, beyond 2 mm)
  await page.getByTestId('ease-input-0').fill('0');
  const cleared = await rows(page);
  record('g2-ease-cleared', { cleared, refusal: await txt(page, 'refusal-text') });
  expect(cleared.residual[0]).toBe(6);
  expect(cleared.verdict).toBe('mismatch');
  await expect(page.getByTestId('apply-correction')).toBeDisabled();
  // with the declared intent gone and the difference present, unconfirming intent makes it an observation
  await page.getByTestId('intent-confirmed').uncheck();
  expect((await rows(page)).verdict).toBe('observation');
  await page.getByTestId('intent-confirmed').check();
  await shot(page, 'g2-ease-cleared');
  // collar too long: 192 mm, mark 84; a notch move cannot fix it
  await pick.selectOption('totalMismatch');
  const long = await rows(page);
  expect(long.ref).toBe(180);
  expect(long.mov).toBe(192);
  expect(long.residual).toEqual([12, 0]);
  expect(await txt(page, 'refusal-text')).toMatch(/cannot fix a different seam length/);
  await expect(page.getByTestId('apply-correction')).toBeDisabled();
  await page.getByTestId('notch-step-minus').click();
  await page.getByTestId('notch-step-minus').click();
  const moved = await rows(page);
  expect(moved.mov).toBe(192);
  await expect(page.getByTestId('apply-correction')).toBeDisabled();
  record('g2-total-mismatch', { long, moved });
  await shot(page, 'g2-collar-too-long');
  // back to the signature case
  await pick.selectOption('signature');
  expect((await rows(page)).residual).toEqual([12, -12]);
});
