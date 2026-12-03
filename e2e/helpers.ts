import { expect, type Page } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = process.cwd();
export const VER = join(ROOT, 'evidence', 'verification');
export const SHOTS = join(VER, 'screenshots');
mkdirSync(SHOTS, { recursive: true });
export const truth = JSON.parse(readFileSync(join(VER, 'scans', 'truth.json'), 'utf8'));

/** Parse "+12.0 mm" / "\u221212.0 mm" / "180.0 mm" to a number. */
export const num = (s: string): number => parseFloat(s.replace(/\u2212/g, '-').replace(/[^0-9+\-.]/g, ''));
export const txt = async (page: Page, id: string) => (await page.getByTestId(id).innerText()).trim();
export const val = async (page: Page, id: string) => num(await txt(page, id));

export async function openApp(page: Page) {
  await page.goto('/');
  await page.getByTestId('walk-the-seam').waitFor();
}

export function record(name: string, data: unknown) {
  mkdirSync(join(VER, 'raw'), { recursive: true });
  writeFileSync(join(VER, 'raw', name + '.json'), JSON.stringify(data, null, 1));
}

export interface ImportOpts { knownMm?: number; ids?: ['P4' | 'P6', 'Q5' | 'Q9'] }

/** Import one scan through the public UI. Clicks are computed from the generator's ground-truth pixel coordinates. */
export async function importPiece(page: Page, slot: 'a' | 'b', key: string, knownMm = truth.rulerMm) {
  const t = truth.images[key];
  await page.getByTestId(`import-file-${slot}`).setInputFiles(join(VER, 'scans', t.file));
  const img = page.getByAltText(/Scan of/).nth(slot === 'a' ? 0 : 1);
  await img.waitFor();
  await page.waitForTimeout(400);
  const click = async (p: { x: number; y: number }) => {
    await img.scrollIntoViewIfNeeded();
    const b = (await img.boundingBox())!;
    await page.mouse.click(b.x + (p.x / t.sizePx[0]) * b.width, b.y + (p.y / t.sizePx[1]) * b.height);
    await page.waitForTimeout(60);
  };
  await page.getByTestId(`tool-scale-${slot}`).click();
  await click(t.scalePx.a);
  await click(t.scalePx.b);
  await page.getByTestId(`scale-mm-${slot}`).fill(String(knownMm));
  await page.getByTestId(`tool-trace-${slot}`).click();
  for (const p of t.tracePx) await click(p);
  await page.getByTestId(`place-notch-${slot}`).click();
  await click(t.notchPx);
  await page.getByTestId(`starts-at-${slot}`).selectOption(truth.startsAt[t.piece]);
  const b = (await img.boundingBox())!;
  return { displayScale: b.width / t.sizePx[0] };
}

export async function importPair(page: Page, a: string, b: string, knownB = truth.rulerMm) {
  await page.getByTestId('check-my-pattern').click();
  await page.getByTestId('import-file-a').waitFor();
  const sa = await importPiece(page, 'a', a);
  const sb = await importPiece(page, 'b', b, knownB);
  await page.getByTestId('confirm-start').check();
  await page.getByTestId('import-open-workbench').click();
  await page.getByTestId('walk-the-seam').waitFor();
  return { sa, sb };
}

export async function rows(page: Page) {
  return {
    ref: await val(page, 'total-reference'),
    mov: await val(page, 'total-moving'),
    residual: [await val(page, 'residual-0'), await val(page, 'residual-1')] as [number, number],
    offset: [await val(page, 'offset-0'), await val(page, 'offset-1')] as [number, number],
    verdict: await page.getByTestId('verdict').getAttribute('data-verdict'),
  };
}

export async function shot(page: Page, name: string) {
  await page.screenshot({ path: join(SHOTS, name + '.png') });
}

export { expect };
