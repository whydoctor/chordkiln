// Nothing in the idea panel may move while you use it. Run like smoke.mjs.
import { chromium } from 'playwright-core';
import { openDemo } from './open.mjs';
const exe = process.env.CHROME, url = process.env.URL ?? 'http://127.0.0.1:4173/', shots = process.env.SHOTS;
const b = await chromium.launch({ executablePath: exe || undefined, channel: exe ? undefined : 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage(); let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) bad++; };
const B = (n) => p.getByRole('button', { name: n, exact: true });
for (const [w, h, detailed] of [[1440, 900], [1000, 760], [390, 844], [1440, 900, true]]) {
  await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await openDemo(p); if (detailed) { await B('Detailed view').click(); await B('Random').click(); }
  const snap = () => p.evaluate(() => { const r = document.querySelector('.rnd'), y0 = r.getBoundingClientRect().top; return Object.fromEntries([...r.querySelectorAll('.in,.keys2 .btn,#g-style,#g-mood,#g-bars,.seg,.chk,#g-where,.got,.got .btn,.gen,.note2')].map((e, i) => { const q = e.getBoundingClientRect(); return [i + ' ' + (e.id || e.className || e.tagName) + ' ' + (e.matches('.btn') ? e.textContent : ''), [q.left, q.top - y0, q.width, q.height].map(Math.round).join()]; })); });
  await p.waitForTimeout(500); const first = await snap(), moved = new Set(), look = async (why) => { await p.waitForTimeout(380); const n = await snap(); for (const k in first) if (first[k] !== n[k]) moved.add(why + ': ' + k + first[k] + ' > ' + n[k]); };
  for (let i = 0; i < 8; i++) { await B('Another key').click(); await look('another key'); }
  for (const m of ['mysterious', 'dreamy', 'keep', 'any']) { await p.locator('#g-mood').selectOption(m); await look('mood ' + m); if (m === 'mysterious') for (let i = 0; i < 4; i++) { await B('Another key').click(); await look('mood key'); } }
  for (let i = 0; i < 5; i++) { await B('Generate').click(); await look('generate'); } for (const s of ['dnb', 'futurebass', 'any']) { await p.locator('#g-style').selectOption(s); await look('style ' + s); }
  await B('Set my own').click(); await look('own tempo'); await p.locator('#g-where').selectOption('end'); await look('append'); await p.locator('#g-where').selectOption('all'); if (shots) await p.screenshot({ path: `${shots}/still-${w}${detailed ? 'd' : ''}.png` });
  ok(`panel holds still at ${w}${detailed ? ' detailed' : ''}`, !moved.size, [...moved].slice(0, 6).join('\n     '));
}
await b.close(); process.exit(bad ? 1 : 0);
