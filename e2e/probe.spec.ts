import { test, expect } from '@playwright/test';
import { join } from 'node:path';
import { openApp, record, truth, VER } from './helpers';

test('probe import edge cases', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 });
  await openApp(page);
  await page.getByTestId('check-my-pattern').click();
  const t = truth.images['P4'];
  await page.getByTestId('import-file-a').setInputFiles(join(VER, 'scans', t.file));
  const img = page.getByAltText(/Scan of/).first();
  await img.waitFor();
  await page.waitForTimeout(400);
  const click = async (p: { x: number; y: number }) => {
    const b = (await img.boundingBox())!;
    await page.mouse.click(b.x + (p.x / t.sizePx[0]) * b.width, b.y + (p.y / t.sizePx[1]) * b.height);
    await page.waitForTimeout(100);
  };
  const state = async (tag: string) => ({
    tag,
    err: (await page.getByTestId('import-error').count()) ? (await page.getByTestId('import-error').innerText()).replace(/\s+/g, ' ') : null,
    status: (await page.getByTestId('status-a').innerText()).replace(/\s+/g, ' '),
    checklist: (await page.getByTestId('import-checklist').innerText()).replace(/\s+/g, ' '),
    openDisabled: await page.getByTestId('import-open-workbench').isDisabled(),
  });
  const out: unknown[] = [];
  await page.getByTestId('tool-trace-a').click();
  await click(t.tracePx[0]);
  out.push(await state('one trace point'));
  await click(t.tracePx[0]);
  out.push(await state('same point twice'));
  await page.getByTestId('tool-scale-a').click();
  await click(t.scalePx.a);
  await click(t.scalePx.a);
  out.push(await state('coincident scale points'));
  await page.getByTestId('scale-mm-a').fill('0');
  out.push(await state('known mm = 0'));
  await page.getByTestId('scale-mm-a').fill('-5');
  out.push(await state('known mm = -5'));
  await click(t.scalePx.b);
  await page.getByTestId('scale-mm-a').fill('150');
  out.push(await state('scale ok'));
  await page.getByTestId('import-open-workbench').click();
  await page.waitForTimeout(300);
  out.push({ afterOpen: await page.getByTestId('screen').getAttribute('data-screen'), err: (await page.getByTestId('import-error').count()) ? await page.getByTestId('import-error').innerText() : null });
  // notch at an end of the line
  await page.getByTestId('tool-trace-a').click();
  for (const p of t.tracePx.slice(1)) await click(p);
  await page.getByTestId('place-notch-a').click();
  await click(t.tracePx[0]);
  out.push(await state('notch at trace end'));
  await click({ x: 600, y: 300 });
  out.push(await state('notch far from line'));
  record('probe-import', out);
});

test('probe import edge cases 2: bad scale reported on open; end notch', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 });
  await openApp(page);
  await page.getByTestId('check-my-pattern').click();
  const t = truth.images['P4'];
  await page.getByTestId('import-file-a').setInputFiles(join(VER, 'scans', t.file));
  const img = page.getByAltText(/Scan of/).first();
  await img.waitFor();
  await page.waitForTimeout(400);
  const click = async (p: { x: number; y: number }) => {
    const b = (await img.boundingBox())!;
    await page.mouse.click(b.x + (p.x / t.sizePx[0]) * b.width, b.y + (p.y / t.sizePx[1]) * b.height);
    await page.waitForTimeout(100);
  };
  const err = async () => ((await page.getByTestId('import-error').count()) ? (await page.getByTestId('import-error').innerText()).replace(/\s+/g, ' ') : null);
  const out: Record<string, unknown> = {};
  await page.getByTestId('tool-scale-a').click();
  await click(t.scalePx.a);
  await click(t.scalePx.a);
  out.coincidentAfterClicks = await err();
  await page.getByTestId('scale-mm-a').fill('150');
  out.coincidentAfterMm = await err();
  out.coincidentStatus = await page.getByTestId('status-a').innerText();
  await page.getByTestId('import-open-workbench').click();
  out.coincidentOnOpen = await err();
  await page.getByTestId('scale-point-a-2').count().then((c) => (out.scaleMarkers = c));
  // zero mm with distinct points
  await click(t.scalePx.b);
  await page.getByTestId('scale-mm-a').fill('0');
  out.zeroMmMsg = await err();
  out.zeroMmStatus = await page.getByTestId('status-a').innerText();
  await page.getByTestId('import-open-workbench').click();
  out.zeroMmOnOpen = await err();
  await page.getByTestId('scale-mm-a').fill('150');
  await page.getByTestId('tool-trace-a').click();
  for (const p of t.tracePx) await click(p);
  await page.getByTestId('place-notch-a').click();
  // 10 mm before the far end along the last chord, then nudge the notch marker toward the end by keyboard
  const e = t.tracePx[4], s = t.tracePx[3];
  const L = Math.hypot(e.x - s.x, e.y - s.y);
  const back = (10 * t.ppm) / L;
  await click({ x: e.x + (s.x - e.x) * back, y: e.y + (s.y - e.y) * back });
  out.endNotchPlaced = await page.getByTestId('status-a').innerText();
  await page.getByTestId('notch-marker-a').focus();
  const seq: unknown[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+ArrowDown');
    seq.push({ i, err: await err(), status: (await page.getByTestId('status-a').innerText()).replace(/.*Notch: /, '') });
  }
  out.endNotchSeq = seq;
  out.endNotchErr = await err();
  out.endNotchStatus = await page.getByTestId('status-a').innerText();
  // a point 0.3 px from the previous trace point
  await page.getByTestId('tool-trace-a').click();
  await click({ x: t.tracePx[4].x + 0.3, y: t.tracePx[4].y });
  out.nearDuplicateErr = await err();
  out.nearDuplicateStatus = await page.getByTestId('status-a').innerText();
  record('probe-import-2', out);
  expect(String(out.endNotchErr)).toMatch(/end of the line/);
  expect(String(out.zeroMmOnOpen)).toMatch(/above 0/);
  expect(String(out.coincidentOnOpen)).toMatch(/scale is not set/);
});
