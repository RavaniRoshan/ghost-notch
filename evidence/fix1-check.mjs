import { chromium } from '@playwright/test';
const b = await chromium.launch();
for (const w of [[360,740],[1280,720],[1366,768]]) {
  const p = await (await b.newContext({ viewport: { width: w[0], height: w[1] } })).newPage();
  await p.goto('http://127.0.0.1:4173/'); await p.getByTestId('walk-the-seam').waitFor(); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const wrap = document.querySelector('.wb-table-wrap'); const tbl = document.querySelector('[data-testid=interval-table]');
    const cv = document.querySelector('.wb-canvas').getBoundingClientRect();
    const lbl = [...document.querySelectorAll('.wb-lbl')].map(l => { const q = l.getBoundingClientRect(); return [l.textContent, q.left >= cv.left - 0.5 && q.right <= cv.right + 0.5]; });
    const vis = (id) => { const q = document.querySelector(`[data-testid=${id}]`).getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth; };
    return { wrapScroll: wrap.scrollWidth, wrapClient: wrap.clientWidth, tbl: tbl.getBoundingClientRect().width, lbl, first: ['walk-the-seam','total-reference','total-moving','mismatch-text','verdict'].map(vis), dim: !!document.querySelector('[data-testid=dimension-label]'), res0: document.querySelector('[data-testid=residual-0]').getBoundingClientRect().right <= wrap.getBoundingClientRect().right };
  });
  console.log(w.join('x'), JSON.stringify(r));
  await p.screenshot({ path: `evidence/fix1-open-${w[0]}.png` });
}
await b.close();