// Run with: npm run build && npm run preview (in another terminal), then: npm run test:browser
import { chromium } from 'playwright-core';
import { openDemo } from './open.mjs';
import fs from 'node:fs';
import MidiPkg from '@tonejs/midi';
const exe = process.env.CHROME, url = process.env.URL ?? 'http://127.0.0.1:4173/', shots = process.env.SHOTS;
const b = await chromium.launch({ executablePath: exe || undefined, channel: exe ? undefined : 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const cx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), p = await cx.newPage(); const errs = [];
// Listen to what actually reaches the speakers.
await p.addInitScript(() => { const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode) { const a = this.context.createAnalyser(); a.fftSize = 2048; c.call(this, a); window.__level = () => { const b = new Float32Array(2048); a.getFloatTimeDomainData(b); return b.reduce((m, x) => Math.max(m, Math.abs(x)), 0); }; } return c.call(this, to, ...r); }; });
const peak = (ms) => p.evaluate(async (ms) => { let m = 0; const t = performance.now(); while (performance.now() - t < ms) { m = Math.max(m, window.__level?.() ?? 0); await new Promise((r) => setTimeout(r, 15)); } return m; }, ms);
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) bad++; };
const shot = (n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
await p.addInitScript(() => { try { if (!localStorage.getItem('chordkiln-prefs')) localStorage.setItem('chordkiln-prefs', '{"view":"detailed"}'); } catch {} });
await p.goto(url); await openDemo(p); await p.waitForTimeout(400); await shot('1-open');
const clips = () => p.locator('.clip b').allTextContents(), N = () => p.locator('.clip').count();
const roll = async () => { const c = p.locator('.rbox canvas'), r = await c.boundingBox(); return { c, r }; }, count = async () => +(await p.locator('.rbox canvas').getAttribute('aria-label')).match(/, (\d+) notes/)[1];
ok('demo opens', (await N()) === 8, (await clips()).join(' '));
// playback
await p.keyboard.press('Space'); await p.waitForTimeout(3000); const pos = await p.locator('.pos').textContent(); ok('plays in time', pos === '2.1' || pos === '1.4' || pos === '2.2', pos); await shot('2-playing'); await p.keyboard.press('Space'); const a1 = await p.locator('.pos').textContent(); await p.waitForTimeout(500); ok('pause holds', (await p.locator('.pos').textContent()) === a1);
await p.waitForTimeout(3200); ok('silent after pause', (await peak(300)) < 0.002);
await p.keyboard.press('Space'); const loud = await peak(6000); ok('audible, no clipping', loud > 0.1 && loud < 1, loud.toFixed(2)); await p.getByLabel('Stop and return to start').click();
// palette: double-click adds one; drag and drop; undo
await p.locator('.chip', { hasText: /^Gm$/ }).first().dblclick(); ok('double-click adds one chord', (await N()) === 9);
await p.keyboard.press('Control+z'); ok('undo', (await N()) === 8); await p.keyboard.press('Control+y'); ok('redo', (await N()) === 9); await p.keyboard.press('Control+z');
await p.locator('.chip', { hasText: /^F$/ }).first().dragTo(p.locator('.clip').nth(1), { targetPosition: { x: 4, y: 20 } }); ok('drag inserts', (await clips())[1] === 'F', (await clips()).join(' ')); await p.keyboard.press('Control+z');
await p.locator('.chip', { hasText: /^F$/ }).first().dragTo(p.locator('.clip').nth(1)); ok('drag onto the middle replaces', (await clips())[1] === 'F' && (await N()) === 8); await p.keyboard.press('Control+z');
// reorder and resize
const box = async (i) => p.locator('.clip').nth(i).boundingBox(); let c0 = await box(0), c2 = await box(2);
await p.mouse.move(c0.x + 30, c0.y + 20); await p.mouse.down(); await p.mouse.move(c2.x + c2.width - 8, c2.y + 20, { steps: 8 }); await p.mouse.up(); ok('reorder', (await clips())[2] === 'Dm9', (await clips()).join(' ')); await p.keyboard.press('Control+z');
c0 = await box(0); await p.mouse.move(c0.x + c0.width - 3, c0.y + 20); await p.mouse.down(); await p.mouse.move(c0.x + c0.width / 2, c0.y + 20, { steps: 6 }); await p.mouse.up(); ok('resize', Math.abs((await box(0)).width - c0.width / 2) < 3); await p.keyboard.press('Control+z'); ok('resize is one undo step', Math.abs((await box(0)).width - c0.width) < 1);
await p.locator('.clip').nth(0).click(); await p.waitForTimeout(150); await shot('3-chord');
await p.getByRole('tab', { name: 'Next', exact: true }).click(); ok('suggestions', (await p.locator('.idea').count()) >= 6); await shot('4-next'); await p.getByRole('tab', { name: 'Outside' }).click(); await shot('5-outside'); await p.getByRole('tab', { name: 'In key' }).click();
await p.locator('#i-q').selectOption('m7'); ok('edit type', (await clips())[0] === 'Dm7'); await p.keyboard.press('Control+z');
// piano roll on lead
await p.locator('.tn', { hasText: 'Lead' }).click(); await p.waitForTimeout(150); let { r } = await roll(); const n0 = await count(); await shot('6-lead');
const X = r.x + 58 + 193 * 8 * 0 + 500, Y = r.y + 60; await p.mouse.move(X, Y); await p.mouse.down(); await p.mouse.move(X + 60, Y, { steps: 5 }); await p.mouse.up(); ok('draw a note', (await count()) === n0 + 1);
await p.keyboard.press('ArrowUp'); await p.keyboard.press('Control+d'); ok('duplicate note', (await count()) === n0 + 2); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); ok('paste note', (await count()) === n0 + 3); await p.keyboard.press('Delete'); ok('delete note', (await count()) === n0 + 2);
await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); ok('select all and delete', (await count()) === 0); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); ok('undo back to start', (await count()) === n0, await count());
await p.mouse.click(X, Y); await p.mouse.click(X + 2, Y, { button: 'right' }); ok('right-click erases', (await count()) === n0);
await p.getByLabel('Piano roll', { exact: true }).locator('#lock').check(); await p.mouse.click(X, Y);
// typing does not trigger shortcuts
await p.locator('#project-name').fill('My test tune'); await p.keyboard.press('Space'); ok('space types in the name box', (await p.locator('#project-name').inputValue()) === 'My test tune '); await p.keyboard.press('Enter');
// key change moves music
await p.locator('#key').selectOption('4'); ok('key change moves chords', (await clips())[0] === 'Em9', (await clips()).join(' ')); await p.keyboard.press('Control+z');
// export
await p.getByRole('button', { name: 'Export' }).click(); await shot('7-export'); const [dl] = await Promise.all([p.waitForEvent('download'), p.getByText('All tracks, MIDI').click()]); const m = new MidiPkg.Midi(fs.readFileSync(await dl.path())); ok('MIDI download', dl.suggestedFilename() === 'My test tune.mid' && m.tracks.filter((t) => t.notes.length).length === 4 && Math.round(m.header.tempos[0].bpm) === 96, m.tracks.map((t) => t.name + ':' + t.notes.length).join(' '));
await p.getByRole('button', { name: 'Export' }).click(); const [pj] = await Promise.all([p.waitForEvent('download'), p.getByText('Project file').click()]); const pjPath = await pj.path(); ok('project download', JSON.parse(fs.readFileSync(pjPath)).name === 'My test tune', pj.suggestedFilename());
// saving
const c1 = await count(); await p.waitForTimeout(1000); await p.reload(); await p.waitForSelector('.clip'); ok('restored after refresh', (await p.locator('#project-name').inputValue()) === 'My test tune'); await p.locator('.tn', { hasText: 'Lead' }).click(); ok('notes restored', (await count()) === c1);
await p.getByRole('button', { name: 'Projects' }).click(); await p.waitForTimeout(200); await shot('8-projects'); fs.copyFileSync(pjPath, '/tmp/t.chordkiln.json'); await p.locator('input[type=file]').setInputFiles('/tmp/t.chordkiln.json'); await p.waitForTimeout(300); ok('opens a project file', (await p.locator('#project-name').inputValue()).includes('imported'));
await p.getByRole('button', { name: 'Projects' }).click(); await p.getByRole('button', { name: 'New blank project' }).click(); await p.waitForTimeout(200); ok('new project is empty', (await N()) === 0); await shot('9-empty');
await p.getByRole('button', { name: 'Projects' }).click(); await p.waitForTimeout(150); ok('all projects listed', (await p.locator('.plist li').count()) === 3); await p.locator('.plist .open', { hasText: /^My test tune(?! \()/ }).click(); await p.waitForTimeout(200);
// jump and repeat
const jump = async (bar) => { await p.locator('.ruler span', { hasText: new RegExp(`^${bar}$`) }).scrollIntoViewIfNeeded(); const q = await p.locator('.ruler span', { hasText: new RegExp(`^${bar}$`) }).boundingBox(); await p.mouse.click(q.x + 3, q.y + 15); await p.waitForTimeout(80); };
await p.getByLabel('Stop and return').click(); await jump(6); ok('clicking the ruler jumps there', (await p.locator('.pos').textContent()) === '6.1'); if (!(await p.getByLabel('Repeat the song').getAttribute('class')).includes('on')) await p.getByLabel('Repeat the song').click(); await jump(8); await p.keyboard.press('Space'); await p.waitForTimeout(3300); const wrap = await p.locator('.pos').textContent(); ok('repeat goes from the end to the start', wrap.startsWith('1.'), wrap); await jump(4); await p.waitForTimeout(150); ok('jumps while playing', (await p.locator('.pos').textContent()).startsWith('4.')); await p.keyboard.press('Space');
await p.getByRole('tab', { name: 'Track', exact: true }).click(); await shot('10-track');
for (const [w, h, n] of [[1000, 760, '11-mid'], [390, 844, '12-phone']]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); await shot(n); ok(`export reachable at ${w}`, await p.getByRole('button', { name: 'Export' }).isVisible()); ok(`no sideways overflow at ${w}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
await p.getByRole('button', { name: 'Notes', exact: true }).click(); await p.waitForTimeout(200); await shot('13-phone-notes'); await p.getByRole('button', { name: 'Details', exact: true }).click(); await p.waitForTimeout(200); await shot('14-phone-details');
ok('no errors', !errs.length, errs.join(' | ')); await b.close(); process.exit(bad ? 1 : 0);
