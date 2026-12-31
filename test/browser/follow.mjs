// While a song plays, the view belongs to whoever is holding it. Run like smoke.mjs.
import { chromium } from 'playwright-core';
import { openDemo } from './open.mjs';
const exe = process.env.CHROME, url = process.env.URL ?? 'http://127.0.0.1:4173/';
const b = await chromium.launch({ executablePath: exe || undefined, channel: exe ? undefined : 'chrome', args: ['--autoplay-policy=no-user-gesture-required'], ignoreDefaultArgs: ['--hide-scrollbars'] }); let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) bad++; };
for (const detailed of [false, true]) {
  const p = await b.newPage({ viewport: { width: 900, height: 800 } }); await p.goto(url); await openDemo(p); if (detailed) await p.getByRole('button', { name: 'Detailed view' }).click();
  const name = detailed ? 'detailed' : 'simple', sel = detailed ? '.rbox' : '.scroller', L = () => p.locator(sel).evaluate((e) => e.scrollLeft), key = detailed ? 0.1 : 0.058;
  await p.locator('.scroller').evaluate((e) => { e.scrollLeft = 1e5; }); const q = await p.locator('.ruler span', { hasText: /^7$/ }).boundingBox(); await p.mouse.click(q.x + 3, q.y + 15); await p.keyboard.press('Space'); await p.waitForTimeout(500); const far = await L(); ok(name + ': follows the song', far > 60, far);
  const r = await p.locator(sel).evaluate((e) => { const q = e.getBoundingClientRect(); return { x: q.left, y: q.top + e.clientHeight + (e.offsetHeight - e.clientHeight) / 2, w: e.clientWidth, max: e.scrollWidth }; }), thumb = r.x + 12 + ((far + r.w / 2) / r.max) * (r.w - 24);
  await p.mouse.move(thumb, r.y); await p.mouse.down(); await p.mouse.move(thumb - 500, r.y, { steps: 6 }); await p.waitForTimeout(700); const held = await L(); ok(name + ': stays put while the scrollbar is held', held < 20, held); await p.mouse.up(); await p.waitForTimeout(500); ok(name + ': returns on release', (await L()) > 60, await L());
  await p.mouse.move(r.x + r.w / 2, r.y - 60); await p.mouse.wheel(-1500, 0); await p.waitForTimeout(500); const w = await L(); await p.waitForTimeout(1300); ok(name + ': wheel scrolls freely, then returns', w < 20 && (await L()) > 60, `${w} > ${await L()}`); await p.close();
}
{ const c = await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.goto(url); await openDemo(p); const cd = await c.newCDPSession(p), L = () => p.locator('.scroller').evaluate((e) => e.scrollLeft), t = (type, x) => cd.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 145 }] });
  await p.locator('.scroller').evaluate((e) => { e.scrollLeft = 300; }); await p.waitForTimeout(200); await p.touchscreen.tap(200, 145); await p.waitForTimeout(100); const at = await p.locator('.pos').textContent(); ok('phone: tapping the ruler jumps there', +at.split('.')[0] > 4, at);
  await p.getByRole('button', { name: 'Play (Space)' }).tap(); await p.waitForTimeout(400); await t('touchStart', 60); for (let x = 80; x <= 370; x += 20) { await t('touchMove', x); await p.waitForTimeout(16); } await p.waitForTimeout(700); const h = await L(); ok('phone: stays put under your finger', h < 120, h); await t('touchEnd'); await p.waitForTimeout(700); ok('phone: returns when you lift it', (await L()) > h + 60, await L()); await c.close(); }
await b.close(); process.exit(bad ? 1 : 0);
