import { chromium } from '@playwright/test';

const URL = 'http://127.0.0.1:4173/';
const out = [];
const log = (k, v) => { out.push([k, v]); console.log(k, JSON.stringify(v)); };
const browser = await chromium.launch();
let fail = 0;
for (const vp of [{ width: 360, height: 740 }, { width: 1366, height: 768 }]) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror ' + e.message));
  page.on('requestfailed', (r) => errs.push('reqfailed ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errs.push('http ' + r.status() + ' ' + r.url()); });
  await page.goto(URL);
  await page.getByTestId('walk-the-seam').waitFor();
  const tag = `${vp.width}x${vp.height}`;
  const inside = {};
  for (const id of ['walk-the-seam', 'total-reference', 'total-moving', 'mismatch-text', 'verdict']) {
    const b = await page.getByTestId(id).boundingBox();
    inside[id] = b && b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height ? 'in' : JSON.stringify(b);
    if (inside[id] !== 'in') fail++;
  }
  log(tag + ' first viewport', inside);
  log(tag + ' totals', [await page.getByTestId('total-reference').innerText(), await page.getByTestId('total-moving').innerText()]);
  log(tag + ' mismatch', await page.getByTestId('mismatch-text').innerText());
  log(tag + ' offsets', [await page.getByTestId('offset-0').innerText(), await page.getByTestId('offset-1').innerText(), await page.getByTestId('residual-0').innerText(), await page.getByTestId('residual-1').innerText()]);
  if (vp.width === 1366) {
    await page.getByTestId('walk-the-seam').click();
    await page.getByTestId('stop-text').waitFor({ timeout: 15000 });
    log('stop-text', await page.getByTestId('stop-text').innerText());
    await page.getByTestId('apply-correction').click();
    log('after apply residuals', [await page.getByTestId('residual-0').innerText(), await page.getByTestId('residual-1').innerText(), await page.getByTestId('offset-0').innerText(), await page.getByTestId('offset-1').innerText()]);
    log('verdict after', await page.getByTestId('verdict').getAttribute('data-verdict'));
    await page.getByTestId('print-correction').click();
    await page.getByTestId('slip').waitFor();
    log('print', { paper: await page.getByTestId('slip').getAttribute('data-paper'), move: await page.getByTestId('slip-movement').innerText() });
    const bar = await page.getByTestId('slip-bar-50mm').boundingBox();
    log('bar px (96dpi => 50mm=188.976)', bar && bar.width);
    await page.getByTestId('paper-Letter').check();
    log('letter', await page.getByTestId('slip').getAttribute('data-paper'));
    await page.getByTestId('back-to-workbench').click();
    await page.getByTestId('walk-the-seam').waitFor();
    // import journey
    await page.getByTestId('check-my-pattern').click();
    await page.getByTestId('import-file-a').waitFor();
    log('import screen', await page.getByTestId('screen').getAttribute('data-screen'));
    const key = JSON.parse((await import('node:fs')).readFileSync('public/samples/sample-pair.json', 'utf8'));
    for (const id of ['a', 'b']) {
      const pc = key.pieces[id];
      await page.getByTestId(`import-file-${id}`).setInputFiles('public/samples/' + pc.file);
      const img = page.getByAltText(/Scan of/).nth(id === 'a' ? 0 : 1);
      await img.waitFor(); await page.waitForTimeout(500);
      const click = async (p) => { await img.scrollIntoViewIfNeeded();
        const b = await img.boundingBox();
        await page.mouse.click(b.x + (p[0] / pc.imageSizePx[0]) * b.width, b.y + (p[1] / pc.imageSizePx[1]) * b.height); await page.waitForTimeout(150);
      };
      await page.getByTestId(`tool-scale-${id}`).click(); await page.waitForTimeout(1500);
      if(id==='a'){const b=await img.boundingBox(); log('vp',[await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollHeight]), b]); log('hit',await page.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e&&(e.tagName+'.'+e.className+' scrollY='+scrollY+' '+innerHeight)},[b.x+(90/855)*b.width,b.y+(303.5/394)*b.height])); log('tool pressed', await page.getByTestId('tool-scale-a').getAttribute('aria-pressed'));} await click(pc.scalePx.a); await click(pc.scalePx.b); log('err '+id, (await page.getByTestId('import-error').count()) ? await page.getByTestId('import-error').innerText() : 'none'); log('scale markers '+id, [await page.getByTestId('scale-point-'+id+'-1').count(), await page.getByTestId('scale-point-'+id+'-2').count()]);
      await page.getByTestId(`scale-mm-${id}`).fill('100');
      await page.getByTestId(`tool-trace-${id}`).click();
      for (const p of pc.tracePx) await click(p);
      await page.getByTestId(`place-notch-${id}`).click();
      await click(pc.notchPx);
      await page.getByTestId(`starts-at-${id}`).selectOption(pc.startsAt);
      log('status '+id, [await page.getByTestId('status-'+id).innerText(), (await page.getByTestId('import-error').count()) ? await page.getByTestId('import-error').innerText() : '', await img.boundingBox()]);
    }
    await page.getByTestId('confirm-start').check();
    log('import checklist', await page.getByTestId('import-checklist').innerText());
    await page.getByTestId('import-open-workbench').click();
    await page.getByTestId('walk-the-seam').waitFor();
    log('import wb', { est: (await page.getByTestId('estimate-label').innerText()).slice(0, 30), verdict: await page.getByTestId('verdict').getAttribute('data-verdict'), tot: [await page.getByTestId('total-reference').innerText(), await page.getByTestId('total-moving').innerText()], res: [await page.getByTestId('residual-0').innerText(), await page.getByTestId('residual-1').innerText()] });
    await page.getByTestId('intent-confirmed').check();
    log('import mismatch', await page.getByTestId('mismatch-text').innerText());
    await page.getByTestId('apply-correction').click();
    await page.getByTestId('print-correction').click();
    await page.getByTestId('slip').waitFor();
    log('import slip', { move: await page.getByTestId('slip-movement').innerText(), transfer: (await page.getByTestId('transfer-instruction').innerText()).slice(0, 160) });
    await page.getByTestId('back-to-workbench').click();
    await page.getByTestId('start-over').click();
    log('start over to', await page.getByTestId('total-reference').innerText());
    await page.getByTestId('check-my-pattern').click();
    await page.getByTestId('import-back').click();
    await page.getByTestId('walk-the-seam').waitFor();
    log('back to sample', await page.getByTestId('mismatch-text').innerText());
  }
  log(tag + ' console errors', errs);
  if (errs.length) fail++;
  await ctx.close();
}
await browser.close();
console.log('FAILS', fail);










