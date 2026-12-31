// On phones, no chord may be cut off and the Add button must stay reachable. Run like smoke.mjs.
import { chromium } from 'playwright-core';
const exe = process.env.CHROME, url = process.env.URL ?? 'http://127.0.0.1:4173/', shots = process.env.SHOTS;
const b = await chromium.launch({ executablePath: exe || undefined, channel: exe ? undefined : 'chrome', ignoreDefaultArgs: ['--hide-scrollbars'] }); let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) bad++; };
for (const isMobile of [true, false]) for (const [w, h] of [[390, 844], [390, 660], [360, 560], [600, 700]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: isMobile, isMobile }), p = await c.newPage(); await p.goto(url); await p.waitForSelector('.clip'); await p.locator('.panes button').nth(1).click(); await p.waitForTimeout(400);
  const strip = await p.evaluate(() => { const s = document.querySelector('.scroller'); return s.getBoundingClientRect().top + s.clientHeight - document.querySelector('.clip').getBoundingClientRect().bottom; });
  await p.locator('.clip').first().click(); await p.locator('.cols .chip').first().click(); const out = [];
  for (const t of ['Basic', 'Colorful']) { await p.getByRole('button', { name: t, exact: true }).click(); await p.locator('.pick').evaluate((e) => e.scrollTo(0, 1e5)); await p.waitForTimeout(150);
    out.push(await p.evaluate(() => { const R = (e) => e.getBoundingClientRect(), chips = [...document.querySelectorAll('.cols .chip')], foot = R(document.querySelector('.pbot')), nav = R(document.querySelector('.panes')).top, add = R(document.querySelector('.pbot .btn')); const spill = chips.filter((e) => { const g = document.createRange(), r = R(e); return [...e.childNodes].some((n) => { if (n instanceof Element && n.matches('.star')) return false; g.selectNodeContents(n); return g.getBoundingClientRect().right > r.right - 2; }); }); return { last: Math.max(...chips.map((e) => R(e).bottom)) + 5 <= foot.top, add: add.bottom <= nav, spill: spill.map((e) => e.textContent) }; }));
    if (shots) { await p.locator('.pick').evaluate((e) => e.scrollTo(0, 0)); await p.screenshot({ path: `${shots}/p-${isMobile ? 't' : 'm'}${w}x${h}-${t}.png` }); } }
  ok(`${w}x${h}${isMobile ? ' touch' : ''}`, strip >= 6 && out.every((o) => o.last && o.add && !o.spill.length), `strip room ${strip} ${JSON.stringify(out)}`); await c.close();
}
await b.close(); process.exit(bad ? 1 : 0);
