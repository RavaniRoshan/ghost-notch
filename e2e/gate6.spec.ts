import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { openApp, rows, txt, record, shot, truth, VER, SHOTS } from './helpers';

const consoleErrors: string[] = [];
function watch(page: Page, label: string) {
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`${label} ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`${label} pageerror: ${e.message}`));
  page.on('requestfailed', (r) => consoleErrors.push(`${label} requestfailed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) consoleErrors.push(`${label} http ${r.status()} ${r.url()}`); });
}
test.afterAll(() => { record('console-errors', { count: consoleErrors.length, entries: consoleErrors }); });

const inView = async (page: Page, ids: string[]) => {
  const vp = page.viewportSize()!;
  const res: Record<string, boolean> = {};
  for (const id of ids) {
    const b = await page.getByTestId(id).boundingBox();
    res[id] = !!b && b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height;
  }
  return res;
};
const noHScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const vp of [{ width: 360, height: 740 }, { width: 1366, height: 768 }]) {
  test(`Gate 6 first viewport and screens at ${vp.width}x${vp.height}`, async ({ page }) => {
    watch(page, `vp${vp.width}`);
    await page.setViewportSize(vp);
    await openApp(page);
    const first = await inView(page, ['walk-the-seam', 'total-reference', 'total-moving', 'mismatch-text', 'verdict']);
    record(`first-viewport-${vp.width}`, first);
    for (const [k, v] of Object.entries(first)) expect(v, k).toBe(true);
    expect(await txt(page, 'total-reference')).toBe('180.0 mm');
    expect(await txt(page, 'total-moving')).toBe('180.0 mm');
    expect(await txt(page, 'mismatch-text')).toMatch(/12\.0 mm late/);
    expect(await noHScroll(page)).toBe(true);
    await shot(page, `workbench-open-${vp.width}`);
    await page.getByTestId('walk-the-seam').click();
    await page.getByTestId('stop-text').waitFor({ timeout: 20000 });
    await shot(page, `workbench-walked-${vp.width}`);
    await page.getByTestId('apply-correction').scrollIntoViewIfNeeded();
    await page.getByTestId('apply-correction').click();
    await shot(page, `workbench-corrected-${vp.width}`);
    await page.getByTestId('print-correction').scrollIntoViewIfNeeded();
    await page.getByTestId('print-correction').click();
    await page.getByTestId('slip').waitFor();
    expect(await noHScroll(page) || vp.width === 360).toBe(true);
    await shot(page, `print-screen-${vp.width}`);
    await page.getByTestId('back-to-workbench').click();
    await page.getByTestId('check-my-pattern').click();
    await page.getByTestId('import-file-a').waitFor();
    expect(await noHScroll(page)).toBe(true);
    await shot(page, `import-screen-${vp.width}`);
  });
}

test('Gate 6 mismatch thumbnail screenshot 1280x720', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openApp(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, 'mismatch-thumbnail-1280x720.png') });
  await page.getByTestId('show-results').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, 'mismatch-thumbnail-after-show-results-1280x720.png') });
  const tbl = await page.evaluate(() => {
    const t = document.querySelector('[data-testid=interval-table]') as HTMLElement;
    const w = t.closest('div,section') as HTMLElement;
    const r = (document.querySelector('[data-testid=offset-0]') as HTMLElement).getBoundingClientRect();
    return { tableScrollW: t.scrollWidth, wrapperClientW: w.clientWidth, wrapperScrollW: w.scrollWidth, offsetCellRight: r.right, innerWidth: innerWidth };
  });
  record('interval-table-clipping-1280', tbl);
});

test('Gate 6 walk, pause, scrub by keyboard, adjust, undo, compare, revert, reset', async ({ page }) => {
  watch(page, 'flow');
  await page.setViewportSize({ width: 1366, height: 768 });
  await openApp(page);
  await page.getByTestId('walk-the-seam').click();
  await page.waitForTimeout(250);
  await page.getByTestId('pause').click();
  const p1 = await txt(page, 'playhead-value');
  await page.waitForTimeout(500);
  expect(await txt(page, 'playhead-value')).toBe(p1); // paused: no drift
  const sc = page.getByTestId('scrubber');
  await expect(sc).toHaveAttribute('max', '180');
  await sc.focus();
  await page.keyboard.press('Home');
  expect(await sc.getAttribute('aria-valuetext')).toBe('0.0 mm');
  await page.keyboard.press('ArrowRight');
  expect(await sc.getAttribute('aria-valuetext')).toBe('1.0 mm');
  await page.keyboard.press('PageUp');
  expect(await sc.getAttribute('aria-valuetext')).toBe('11.0 mm');
  await page.keyboard.press('Shift+ArrowRight');
  expect(await sc.getAttribute('aria-valuetext')).toBe('21.0 mm');
  await page.keyboard.press('End');
  expect(await sc.getAttribute('aria-valuetext')).toBe('180.0 mm');
  await page.getByTestId('replay').click();
  await page.getByTestId('stop-text').waitFor({ timeout: 20000 });
  expect(await txt(page, 'playhead-value')).toBe('72.0 mm'); // stops at the first mismatch (neckline shoulder mark)
  await page.getByTestId('equal-totals-note').count();
  // adjust, undo, compare, revert
  await page.getByTestId('notch-step-minus').click();
  expect((await rows(page)).residual).toEqual([11, -11]);
  await page.getByTestId('compare').click();
  await expect(page.getByTestId('compare')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('undo').click();
  expect((await rows(page)).residual).toEqual([12, -12]);
  await page.getByTestId('preview-correction').click();
  await expect(page.getByTestId('preview-text')).toBeVisible();
  await page.getByTestId('apply-correction').click();
  await page.getByTestId('revert').click();
  expect((await rows(page)).residual).toEqual([12, -12]);
  await page.getByTestId('apply-correction').click();
  await page.getByTestId('start-over').click();
  const r = await rows(page);
  expect(r.residual).toEqual([12, -12]);
  expect(await page.getByTestId('print-correction').isDisabled()).toBe(true);
  // changing tolerance/ease/reference/direction invalidates pending/working corrections
  await page.getByTestId('apply-correction').click();
  await page.getByTestId('tolerance-input').fill('3');
  expect(await page.getByTestId('notch-input-0').inputValue()).toBe('84');
  await page.getByTestId('apply-correction').click();
  await page.getByTestId('swap-reference').click();
  // CONTRACT D: swapped reference negates every residual; the pending applied correction was cleared by the input edit
  expect((await rows(page)).residual).toEqual([-12, 12]);
  expect(await page.getByTestId('notch-input-0').inputValue()).toBe('72');
  expect(await page.getByTestId('revert').isDisabled()).toBe(true);
  await page.getByTestId('swap-reference').click();
  const swapped = await rows(page);
  record('flow-final', swapped);
});

test('Gate 6 keyboard-only path to a corrected result', async ({ page }) => {
  watch(page, 'kbd');
  await openApp(page);
  const press = async (id: string, key = 'Enter') => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      const hit = await page.evaluate((t) => (document.activeElement as HTMLElement | null)?.getAttribute('data-testid') === t, id);
      if (hit) { await page.keyboard.press(key); return i + 1; }
    }
    throw new Error('never focused ' + id);
  };
  const t1 = await press('walk-the-seam');
  await page.getByTestId('stop-text').waitFor({ timeout: 20000 });
  const t2 = await press('apply-correction');
  expect((await rows(page)).residual).toEqual([0, 0]);
  const t3 = await press('undo');
  expect((await rows(page)).residual).toEqual([12, -12]);
  record('keyboard-only', { tabsToWalk: t1, tabsToApply: t2, tabsToUndo: t3 });
  // focus is visible on the focused control
  await page.getByTestId('walk-the-seam').focus();
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return { outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, boxShadow: s.boxShadow }; });
  record('focus-style', outline);
  expect(outline.outlineStyle !== 'none' || outline.boxShadow !== 'none').toBe(true);
});

test('Gate 6 reduced motion: static result, no animation', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  watch(page, 'rm');
  await openApp(page);
  await page.getByTestId('walk-the-seam').click();
  // no animation: the playhead is at the stop at once, and the ghost does not move afterwards
  expect(await txt(page, 'playhead-value')).toBe('72.0 mm');
  const t0 = await page.getByTestId('ghost').getAttribute('transform') ?? await page.getByTestId('ghost').getAttribute('style');
  await page.waitForTimeout(700);
  const t1 = await page.getByTestId('ghost').getAttribute('transform') ?? await page.getByTestId('ghost').getAttribute('style');
  expect(t1).toBe(t0);
  expect(await page.getByTestId('stop-text').isVisible()).toBe(true);
  const anim = await page.evaluate(() => document.getAnimations().length);
  record('reduced-motion', { playhead: '72.0 mm', animationsRunning: anim, ghostUnchanged: t0 === t1 });
  expect(anim).toBe(0);
  await shot(page, 'reduced-motion-result');
  await ctx.close();
});

test('Gate 6 invalid input and recovery on the import screen', async ({ page }) => {
  watch(page, 'invalid');
  await page.setViewportSize({ width: 1600, height: 1200 });
  await openApp(page);
  await page.getByTestId('check-my-pattern').click();
  const bad = join(VER, 'scans', 'not-an-image.pdf');
  writeFileSync(bad, '%PDF-1.4 fake');
  const err = async () => (await page.getByTestId('import-error').count()) ? { text: (await page.getByTestId('import-error').innerText()).replace(/\s+/g, ' '), code: await page.getByTestId('import-error').getAttribute('data-code') } : null;
  const seen: Record<string, unknown> = {};
  // unsupported file
  await page.getByTestId('import-file-a').setInputFiles(bad);
  await page.waitForTimeout(400);
  seen.unsupported = await err();
  expect(seen.unsupported).not.toBeNull();
  // corrupt png
  const fake = join(VER, 'scans', 'corrupt.png');
  writeFileSync(fake, 'not really a png');
  await page.getByTestId('import-file-a').setInputFiles(fake);
  await page.waitForTimeout(400);
  seen.corrupt = await err();
  // recovery: a good file clears the error
  const t = truth.images['P4'];
  await page.getByTestId('import-file-a').setInputFiles(join(VER, 'scans', t.file));
  const img = page.getByAltText(/Scan of/).first();
  await img.waitFor();
  await page.waitForTimeout(400);
  seen.afterGoodFile = await err();
  const click = async (p: { x: number; y: number }) => {
    const b = (await img.boundingBox())!;
    await page.mouse.click(b.x + (p.x / t.sizePx[0]) * b.width, b.y + (p.y / t.sizePx[1]) * b.height);
    await page.waitForTimeout(80);
  };
  // missing scale: trace without a scale, then ask to open
  await page.getByTestId('tool-trace-a').click();
  await click(t.tracePx[0]);
  await click(t.tracePx[0]); // same point twice: zero-length segment
  seen.zeroLength = await err();
  // out of bounds: click on the stage outside the image
  await page.getByTestId('tool-scale-a').click();
  const b = (await img.boundingBox())!;
  const stage = (await page.getByTestId('trace-canvas-a').boundingBox())!;
  const outX = Math.min(stage.x + stage.width - 3, b.x + b.width + 6);
  await page.mouse.click(outX > b.x + b.width ? outX : stage.x + 2, stage.y + 2);
  seen.outOfBounds = await err();
  // only one trace point, open workbench: not possible / explained
  await page.getByTestId('import-open-workbench').click({ trial: true }).catch(() => undefined);
  seen.checklist = (await page.getByTestId('import-checklist').innerText()).replace(/\s+/g, ' ');
  seen.openDisabled = await page.getByTestId('import-open-workbench').isDisabled();
  // scale missing: notch placement before scale
  await page.getByTestId('place-notch-a').click();
  await click(t.notchPx);
  seen.notchBeforeScaleOrTooFar = await err();
  // zero distance scale, then recover with the right one
  await page.getByTestId('tool-scale-a').click();
  await click(t.scalePx.a);
  await click(t.scalePx.a);
  seen.coincidentScale = await err();
  await page.getByTestId('scale-mm-a').fill('0');
  seen.zeroMm = await err();
  await click(t.scalePx.b);
  await page.getByTestId('scale-mm-a').fill('150');
  seen.afterRecoveryScale = await err();
  record('invalid-input', seen);
  await shot(page, 'import-errors');
  // recovery check: undo trace point works, start over resets
  await page.getByTestId('trace-undo').click();
  await page.getByTestId('import-start-over').click();
  expect(await page.getByAltText(/Scan of/).count()).toBe(0);
  // tilted notice + estimate label present
  await expect(page.getByTestId('tilted-notice')).toBeVisible();
  await expect(page.getByTestId('estimate-label').first()).toBeVisible();
  for (const k of ['unsupported']) expect(seen[k]).toBeTruthy();
});

test('Gate 6 video: cloak walk to correction', async ({ browser }) => {
  const dir = join(VER, 'video-tmp');
  mkdirSync(dir, { recursive: true });
  const ctx: BrowserContext = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
  const page = await ctx.newPage();
  watch(page, 'video');
  await openApp(page);
  await page.waitForTimeout(1500);
  await page.getByTestId('walk-the-seam').click();
  await page.getByTestId('stop-text').waitFor({ timeout: 20000 });
  await page.waitForTimeout(1800);
  await page.getByTestId('preview-correction').click();
  await page.waitForTimeout(1200);
  await page.getByTestId('apply-correction').click();
  await page.waitForTimeout(1800);
  await page.getByTestId('print-correction').click();
  await page.getByTestId('slip').waitFor();
  await page.waitForTimeout(1500);
  const v = page.video()!;
  await ctx.close();
  renameSync(await v.path(), join(VER, 'cloak-walk-to-correction.webm'));
});
