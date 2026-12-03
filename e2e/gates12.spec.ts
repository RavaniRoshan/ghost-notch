import { test, expect, type Page } from '@playwright/test';
import { openApp, rows, txt, record, shot, importPair, truth } from './helpers';

// Oracle: hand calculation from the brief (72/108 neckline, 84/96 collar, 180 each, ease 0, tol 2).
const set = async (page: Page, id: string, v: string) => { await page.getByTestId(id).fill(v); };

test('Gate 1 signature case through the UI', async ({ page }) => {
  await openApp(page);
  const r0 = await rows(page);
  expect(r0).toMatchObject({ ref: 180, mov: 180, residual: [12, -12], verdict: 'mismatch' });
  expect(await txt(page, 'mismatch-text')).toMatch(/12\.0 mm late/);
  await page.getByTestId('apply-correction').click();
  const r1 = await rows(page);
  expect(r1.residual).toEqual([0, 0]);
  expect(r1.ref).toBe(180); expect(r1.mov).toBe(180);
  expect(r1.verdict).toBe('match');
  await page.getByTestId('undo').click();
  expect((await rows(page)).residual).toEqual([12, -12]);
  await set(page, 'notch-input-0', '80');
  const r2 = await rows(page);
  expect(r2.residual).toEqual([8, -8]);
  expect(r2.ref).toBe(180); expect(r2.mov).toBe(180);
  await page.getByTestId('undo').click();
  expect((await rows(page)).residual).toEqual([12, -12]);
  expect(await page.getByTestId('notch-input-0').inputValue()).toBe('84');
  record('gate1', { r0, r1, r2 });
});

test('Gate 1b: step buttons move the mark 1 mm and change readouts', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('notch-step-minus').click();
  expect((await rows(page)).residual).toEqual([11, -11]);
  await page.getByTestId('notch-step-plus').click();
  await page.getByTestId('notch-step-plus').click();
  expect((await rows(page)).residual).toEqual([13, -13]);
});

test('Gate 2 discretion through the UI (sample: declared +12 on +12 excess)', async ({ page }) => {
  await openApp(page);
  // Editing ease is an input edit and clears the working copy by design (CONTRACT section 5), so the excess is the sample's own +12.
  await set(page, 'ease-input-0', '12');
  expect(await page.getByTestId('notch-input-0').inputValue()).toBe('84');
  const withEase = await rows(page);
  expect(withEase.residual[0]).toBe(0);
  expect(withEase.residual[1]).toBe(-12);
  await set(page, 'ease-input-1', '-12');
  const both = await rows(page);
  expect(both.residual).toEqual([0, 0]);
  expect(both.verdict).toBe('match');
  await set(page, 'ease-input-1', '0');
  await set(page, 'ease-input-0', '0');
  const mism = await rows(page);
  expect(mism.verdict).toBe('mismatch');
  await page.getByTestId('intent-confirmed').uncheck();
  const obs = await rows(page);
  expect(obs.verdict).toBe('observation');
  await expect(page.getByTestId('apply-correction')).toBeDisabled();
  await page.getByTestId('intent-confirmed').check();
  expect((await rows(page)).residual).toEqual([12, -12]);
  record('gate2-ease-sample', { withEase, both, mism, obs });
});

test('Gate 2 discretion on an independent import: declared -6 ease on a -6 excess', async ({ page }) => {
  await openApp(page);
  await importPair(page, 'P4', 'Q9');
  const r = await rows(page);
  expect(r.verdict).toBe('observation');
  expect(Math.abs(r.residual[0] + 6)).toBeLessThan(1.5);
  await set(page, 'ease-input-0', '-6');
  await set(page, 'ease-input-1', '6');
  const after = await rows(page);
  expect(Math.abs(after.residual[0])).toBeLessThan(1.5);
  expect(Math.abs(after.residual[1])).toBeLessThan(1.5);
  record('gate2-ease-import', { r, after });
});

test('Gate 2c: a true total mismatch cannot be cleared by moving a notch (import, ruler declared 10% longer)', async ({ page }) => {
  await openApp(page);
  // piece Q's ruler is declared 165 mm instead of 150 mm, so Q is scaled by 1.1: total 132 vs 120
  await importPair(page, 'P4', 'Q9', 165);
  await page.getByTestId('intent-confirmed').check();
  const r = await rows(page);
  expect(r.ref).toBeGreaterThan(119); expect(r.ref).toBeLessThan(121);
  expect(r.mov).toBeGreaterThan(131); expect(r.mov).toBeLessThan(133);
  const sug = await txt(page, 'refusal-text');
  expect(sug).toMatch(/seam length|total|cannot/i);
  await expect(page.getByTestId('apply-correction')).toBeDisabled();
  await shot(page, 'total-mismatch-refusal');
  const before = r.mov;
  await page.getByTestId('notch-step-plus').click();
  await page.getByTestId('notch-step-plus').click();
  expect((await rows(page)).mov).toBe(before);
  await expect(page.getByTestId('apply-correction')).toBeDisabled();
  record('gate2-total', { r, sug, truthTotals: truth.totals });
});
