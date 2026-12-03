import { chromium } from '@playwright/test';
const U='https://ravaniroshan.github.io/ghost-notch/';
const t=async(p,id)=>(await p.getByTestId(id).innerText()).trim();
const out=[];
for (const [w,h] of [[360,740],[1366,768]]) {
  const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage();
  const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text())}); p.on('pageerror',e=>errs.push(String(e))); p.on('response',r=>{if(r.status()>=400)errs.push(r.status()+' '+r.url())});
  await p.goto(U); await p.getByTestId('walk-the-seam').waitFor();
  const r={w,h,ref:await t(p,'total-reference'),mov:await t(p,'total-moving'),res0:await t(p,'residual-0'),res1:await t(p,'residual-1')};
  await p.screenshot({path:`evidence/live/live-${w}x${h}-before.png`});
  await p.getByTestId('apply-correction').click();
  r.after0=await t(p,'residual-0'); r.after1=await t(p,'residual-1'); r.verdict=await p.getByTestId('verdict').getAttribute('data-verdict');
  await p.screenshot({path:`evidence/live/live-${w}x${h}-after-apply.png`});
  r.errors=errs; out.push(r); await b.close();
}
const b=await chromium.launch(); const c=await b.newContext(); const p=await c.newPage();
for (const x of ['printables/collar-actual-size.svg','printables/neckline-actual-size.svg','samples/sample-pair.json']) { const r=await p.goto(U+x); out.push({url:x,status:r.status(),type:r.headers()['content-type']}); }
await b.close();
console.log(JSON.stringify(out,null,1));
