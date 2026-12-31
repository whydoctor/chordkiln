import { useEffect, useRef } from 'react';
import { DRUMS } from '../presets';
import { Doc, NoteEv, PPQ, barTicks, beatTicks, chordOf, clampP, clipAt, keyOf, lockPitch, mapTrack, newTrack, pitchRole, quantize, snapTo, starts, trackNotes, uid } from '../model';
import { activeChord, chordsToTrack, curTrack, editChordNotes, shiftSelected } from '../actions';
import { engine } from '../engine';
import { Labels, Tool, useS } from '../store';
import { Chord, chordName, quality } from '../theory/chords';
import { chroma, degreeLabel, ivLabel, mod12, pretty, semis, spell } from '../theory/scales';
import { viewEnd } from './Arrange';
import { IBtn } from './bits';

const KEY = 58, RUL = 18, TOP = 40, VEL = 64, HI = 108, LO = 21;
const SNAPS: [string, number][] = [['1/4', PPQ], ['1/4 dotted', PPQ * 1.5], ['1/4 triplet', (PPQ * 2) / 3], ['1/8', PPQ / 2], ['1/8 dotted', PPQ * 0.75], ['1/8 triplet', PPQ / 3], ['1/16', PPQ / 4], ['1/16 dotted', PPQ * 0.375], ['1/16 triplet', PPQ / 6], ['1/32', PPQ / 8], ['Off', 0]];
const GEN = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
const ivOf = (p: number, c: Chord) => { const by = mod12(p - chroma(c.root)), iv = quality(c.q).ivs.find((i) => mod12(semis(i)) === by); return iv ? ivLabel(iv) : GEN[by]; };
const S = () => useS.getState();
type Hit = { n: NoteEv; edge: boolean } | null;

export function Roll({ simple }: { simple?: boolean }) {
  const s = useS(), box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), sp = useRef<HTMLDivElement>(null);
  const v = useRef({ zx: innerWidth < 700 ? 0.07 : 0.1, zy: 15, W: 0, H: 0, dirty: true, len: PPQ / 2, last: 69, key: -1, box: null as null | { x: number; y: number; x2: number; y2: number } }).current;
  const t = s.doc.tracks.find((x) => x.id === s.track) ?? s.doc.tracks[0], drums = t.kind === 'drums', chordsT = t.kind === 'chords';
  const rowH = () => (curTrack().kind === 'drums' ? Math.max(20, v.zy + 5) : v.zy), rows = () => (curTrack().kind === 'drums' ? DRUMS.length : HI - LO + 1);
  const rowOf = (p: number) => (curTrack().kind === 'drums' ? DRUMS.findIndex((x) => x[0] === p) : HI - p), pitchAt = (r: number) => (curTrack().kind === 'drums' ? DRUMS[Math.max(0, Math.min(DRUMS.length - 1, r))][0] : clampP(HI - r));
  const size = () => { if (sp.current) { sp.current.style.width = KEY + viewEnd(S().doc) * v.zx + 'px'; sp.current.style.height = TOP + rows() * rowH() + VEL + 'px'; } v.dirty = true; };

  const draw = () => {
    const c = cv.current, b = box.current; if (!c || !b) return; const g = c.getContext('2d')!, dpr = devicePixelRatio || 1, { W, H } = v, st = S(), d = st.doc, tr = curTrack(), key = keyOf(d), sl = b.scrollLeft, sT = b.scrollTop, zx = v.zx, rh = rowH(), isD = tr.kind === 'drums', bot = H - VEL;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = '600 11px "Barlow Semi Condensed",sans-serif'; g.textBaseline = 'middle';
    const X = (tk: number) => KEY + tk * zx - sl, Y = (r: number) => TOP + r * rh - sT, t0 = sl / zx, t1 = (sl + W - KEY) / zx, r0 = Math.max(0, Math.floor(sT / rh)), r1 = Math.min(rows() - 1, Math.ceil((sT + bot - TOP) / rh));
    g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(KEY, TOP, W - KEY, bot - TOP); g.clip();
    for (let r = r0; r <= r1; r++) { const role = isD ? 'scale' : pitchRole(pitchAt(r), null, key); g.fillStyle = role === 'out' ? '#191a1c' : isD && r % 2 ? '#25272a' : '#292b2e'; g.fillRect(KEY, Y(r), W, rh - 1); }
    const ss = starts(d.clips);
    if (!isD) d.clips.forEach((cl, i) => { const ch = chordOf(cl); if (!ch || ss[i] > t1 || ss[i] + cl.d < t0) return; const x = X(ss[i]), w = cl.d * zx - 1;
      for (let r = r0; r <= r1; r++) { const role = pitchRole(pitchAt(r), ch, key), y = Y(r); if (role === 'scale' || role === 'out') continue; g.fillStyle = role === 'root' ? '#6b4526' : role === 'chord' ? '#47372b' : '#30393a'; g.fillRect(x, y, w, rh - 1); if (role === 'root') { g.fillStyle = '#d98a4e'; g.fillRect(x, y, 3, rh - 1); } if (role === 'ext') { g.fillStyle = '#74b89f'; for (let k = 0; k < w; k += 10) g.fillRect(x + k, y + rh - 2, 4, 1); }
        if (rh >= 12 && w > 24) { g.fillStyle = role === 'root' ? '#f0b98a' : role === 'chord' ? '#b89a80' : '#8fbcab'; g.fillText(ivOf(pitchAt(r), ch), Math.max(x, KEY) + 7, y + rh / 2); } } });
    const beat = beatTicks(d), bar = barTicks(d), step = st.snap * zx >= 7 ? st.snap : 0;
    const lines = (every: number, col: string) => { g.fillStyle = col; for (let k = Math.floor(t0 / every); k * every <= t1; k++) g.fillRect(Math.round(X(k * every)), TOP, 1, H); };
    if (step) lines(step, 'rgba(255,255,255,.035)'); if (beat * zx > 6) lines(beat, 'rgba(255,255,255,.08)'); lines(bar, 'rgba(255,255,255,.24)');
    if (st.ghosts && !isD) { for (const o of d.tracks) { if (o.id === tr.id || o.kind === 'drums') continue; g.strokeStyle = o.color; g.globalAlpha = 0.45; for (const n of trackNotes(d, o)) { if (n.t > t1 || n.t + n.d < t0) continue; g.strokeRect(X(n.t) + 1.5, Y(rowOf(n.p)) + 2.5, Math.max(2, n.d * zx - 3), rh - 6); } } g.globalAlpha = 1; }
    const now = engine.now(), notes = trackNotes(d, tr);
    for (const n of notes) { const r = rowOf(n.p); if (r < 0 || n.t > t1 || n.t + n.d < t0) continue; const x = X(n.t), y = Y(r), w = Math.max(3, n.d * zx - 1), sel = st.notes.has(n.id), hot = engine.playing && now >= n.t && now < n.t + n.d;
      g.globalAlpha = 0.5 + 0.5 * n.v; g.fillStyle = hot ? '#ffe9d2' : tr.color; g.fillRect(x, y, w, rh - 1); g.globalAlpha = 1; g.strokeStyle = sel ? '#fff' : 'rgba(0,0,0,.55)'; g.lineWidth = sel ? 2 : 1; g.strokeRect(x + (sel ? 1 : 0.5), y + (sel ? 1 : 0.5), w - (sel ? 2 : 1), rh - (sel ? 3 : 2)); g.lineWidth = 1;
      if (st.labels !== 'off' && !isD && w > 20 && rh >= 11) { const h = clipAt(d.clips, n.t), ch = h && chordOf(h.clip); g.fillStyle = '#16110c'; g.fillText(st.labels === 'degrees' ? degreeLabel(n.p, key) : st.labels === 'intervals' && ch ? ivOf(n.p, ch) : pretty(spell(n.p, key)) + (Math.floor(n.p / 12) - 1), x + 5, y + rh / 2 + 0.5); } }
    if (v.box) { g.strokeStyle = '#fff'; g.fillStyle = 'rgba(255,255,255,.08)'; const m = v.box, a = [Math.min(m.x, m.x2), Math.min(m.y, m.y2), Math.abs(m.x2 - m.x), Math.abs(m.y2 - m.y)] as const; g.fillRect(...a); g.strokeRect(...a); }
    g.restore();
    // velocity lane
    g.fillStyle = '#202225'; g.fillRect(0, bot, W, VEL); g.fillStyle = '#45494e'; g.fillRect(0, bot, W, 1); g.save(); g.beginPath(); g.rect(KEY, bot + 1, W - KEY, VEL); g.clip();
    for (const n of notes) { if (n.t > t1 || n.t < t0 - 200) continue; const h = n.v * (VEL - 10), x = X(n.t); g.fillStyle = st.notes.has(n.id) ? '#fff' : tr.color; g.fillRect(x, H - h, 3, h); g.fillRect(x, H - h, 8, 3); } g.restore();
    // ruler and chord strip
    g.fillStyle = '#202225'; g.fillRect(0, 0, W, TOP); g.save(); g.beginPath(); g.rect(KEY, 0, W, TOP); g.clip();
    if (d.loop.on) { g.fillStyle = 'rgba(217,138,78,.35)'; g.fillRect(X(d.loop.a), 0, (d.loop.b - d.loop.a) * zx, 5); }
    g.fillStyle = '#b1ada6'; const ev = Math.max(1, Math.ceil(26 / (bar * zx))); for (let k = Math.floor(t0 / bar); k * bar <= t1; k++) if (k % ev === 0) g.fillText(String(k + 1), X(k * bar) + 4, 10);
    d.clips.forEach((cl, i) => { const ch = chordOf(cl); if (ss[i] > t1 || ss[i] + cl.d < t0) return; const x = X(ss[i]), w = cl.d * zx - 1; g.fillStyle = st.clips.has(cl.id) ? '#6b4526' : '#33363a'; g.fillRect(x, RUL, w, TOP - RUL - 1); if (ch && w > 16) { g.save(); g.beginPath(); g.rect(x, RUL, w - 2, 22); g.clip(); g.fillStyle = '#ece8e2'; g.font = '600 13px "Barlow Semi Condensed",sans-serif'; g.fillText(chordName(ch), Math.max(x, KEY) + 6, RUL + 11); g.restore(); } }); g.restore();
    // keys
    g.save(); g.beginPath(); g.rect(0, TOP, KEY, bot - TOP); g.clip(); const ch = activeChord(now);
    for (let r = r0; r <= r1; r++) { const p = pitchAt(r), y = Y(r), black = [1, 3, 6, 8, 10].includes(p % 12), role = isD ? 'scale' : pitchRole(p, ch, key), down = v.key === p || (engine.playing && notes.some((n) => n.p === p && now >= n.t && now < n.t + n.d));
      g.fillStyle = down ? '#f0a56b' : isD ? '#33363a' : black ? '#17181a' : '#d9d5ce'; g.fillRect(0, y, KEY - 1, rh - 1); if (role === 'root' || role === 'chord') { g.fillStyle = role === 'root' ? '#c9702f' : '#8a6a4f'; g.fillRect(KEY - 6, y, 5, rh - 1); }
      g.fillStyle = down ? '#16110c' : isD ? '#ece8e2' : black ? '#96918a' : '#2b2826'; if (isD) g.fillText(DRUMS[r][1], 5, y + rh / 2); else if (p % 12 === 0 || rh >= 14) g.fillText(pretty(spell(p, key)) + (p % 12 === 0 ? Math.floor(p / 12) - 1 : ''), 6, y + rh / 2 + 0.5); }
    g.restore(); g.fillStyle = '#b1ada6'; g.fillText('Velocity', 6, bot + 14); g.fillStyle = '#45494e'; g.fillRect(KEY - 1, 0, 1, H);
    const px = X(now); if (px >= KEY) { g.fillStyle = '#fff'; g.fillRect(px, 0, 1.5, H); }
  };
  useEffect(() => {
    const b = box.current!, c = cv.current!; let id = 0, seen = -1;
    const fit = () => { const dpr = devicePixelRatio || 1; v.W = b.clientWidth; v.H = b.clientHeight; c.width = v.W * dpr; c.height = v.H * dpr; c.style.width = v.W + 'px'; c.style.height = v.H + 'px'; size(); };
    const ro = new ResizeObserver(fit); ro.observe(b); fit();
    const un = useS.subscribe((a, o) => { if (a.doc !== o.doc || a.track !== o.track) size(); v.dirty = true; });
    const loop = () => { const n = engine.now(); if (n !== seen) { seen = n; v.dirty = true; if (engine.playing) { const x = n * v.zx - b.scrollLeft, w = v.W - KEY; if (x > w - 20 || x < 0) b.scrollLeft = Math.max(0, n * v.zx - 30); } } if (v.dirty) { v.dirty = false; draw(); } id = requestAnimationFrame(loop); }; loop();
    const wheel = (e: WheelEvent) => { if (!(e.ctrlKey || e.metaKey || e.altKey)) return; e.preventDefault(); zoom(e.altKey ? 1 : e.deltaY < 0 ? 1.12 : 0.89, e.altKey ? (e.deltaY < 0 ? 1 : -1) : 0, e.offsetX - KEY); };
    b.addEventListener('wheel', wheel, { passive: false }); void document.fonts?.ready.then(() => { v.dirty = true; });
    return () => { ro.disconnect(); un(); cancelAnimationFrame(id); b.removeEventListener('wheel', wheel); };
  }, []);
  useEffect(() => { const l = trackNotes(S().doc, curTrack()), b = box.current; size(); if (b) { if (drums) b.scrollTop = 0; else { const m = l.length ? (Math.min(...l.map((n) => n.p)) + Math.max(...l.map((n) => n.p))) / 2 : 64; b.scrollTop = (HI - m) * v.zy - (b.clientHeight - TOP - VEL) / 2; } } }, [s.track, s.doc.id]);
  const zoom = (f: number, dy = 0, at = 200) => { const b = box.current!, tk = (b.scrollLeft + at) / v.zx, mid = (b.scrollTop + (v.H - TOP - VEL) / 2) / rowH(); v.zx = Math.min(0.8, Math.max(0.02, v.zx * f)); v.zy = Math.min(28, Math.max(7, v.zy + dy)); size(); b.scrollLeft = tk * v.zx - at; if (dy) b.scrollTop = mid * rowH() - (v.H - TOP - VEL) / 2; };

  const hit = (x: number, y: number): Hit => { const b = box.current!, tk = (x - KEY + b.scrollLeft) / v.zx, r = Math.floor((y - TOP + b.scrollTop) / rowH()), l = trackNotes(S().doc, curTrack()); for (let i = l.length - 1; i >= 0; i--) { const n = l[i]; if (rowOf(n.p) === r && tk >= n.t && tk < Math.max(n.t + n.d, n.t + 5 / v.zx)) return { n, edge: curTrack().kind !== 'chords' && (n.t + n.d - tk) * v.zx < 8 && n.d * v.zx > 16 }; } return null; };
  const drop = (d: Doc, ids: Set<string>) => (curTrack().kind === 'chords' ? editChordNotes(d, (c, l) => { const k = l.filter((p) => !ids.has(`${c.id}:${p}`)); return k.length ? k : l; }) : mapTrack(d, curTrack().id, (x) => ({ ...x, notes: x.notes.filter((n) => !ids.has(n.id)) })));
  const touches = useRef(new Map<number, { x: number; y: number }>()).current;

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, b = box.current!, st = S(), base = st.doc, tr = curTrack(), x = e.nativeEvent.offsetX, y = e.nativeEvent.offsetY, key = keyOf(base); c.focus({ preventScroll: true }); c.setPointerCapture(e.pointerId); st.set({ focus: 'roll' });
    let move: (x: number, y: number, m: PointerEvent) => void = () => {}, up = () => {};
    const rect = () => c.getBoundingClientRect(), tick = (px: number) => Math.max(0, (px - KEY + b.scrollLeft) / v.zx), pit = (py: number) => pitchAt(Math.floor((py - TOP + b.scrollTop) / rowH())), snap = e.altKey ? 0 : st.snap;
    if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size > 1) { S().preview(base); return; } }
    const lock = (p: number) => (st.lock && tr.kind !== 'drums' ? lockPitch(p, key) : p);
    if (y > v.H - VEL) { // velocity
      const paint = (px: number, py: number) => { const tk = tick(px), val = Math.max(0.05, Math.min(1, (v.H - py) / (VEL - 10))), near = 9 / v.zx, d = S().doc; if (tr.kind === 'chords') { const h = clipAt(d.clips, tk); if (h) S().preview({ ...d, clips: d.clips.map((k) => (k.id === h.clip.id ? { ...k, v: val } : k)) }); } else S().preview(mapTrack(d, tr.id, (z) => ({ ...z, notes: z.notes.map((n) => (Math.abs(n.t - tk + 3 / v.zx) < near && (!st.notes.size || st.notes.has(n.id)) ? { ...n, v: val } : n)) }))); };
      paint(x, y); move = paint; up = () => S().settle(base);
    } else if (y < TOP) { const go = (px: number) => engine.seek(snapTo(tick(px), st.snap || 1)); go(x); if (!engine.playing) move = go; }
    else if (x < KEY) { const go = (_: number, py: number) => { const p = pit(py); if (p !== v.key) { v.key = v.last = p; engine.preview(tr, [p], 0.8, 0.5); v.dirty = true; } }; go(x, y); move = go; up = () => { v.key = -1; v.dirty = true; }; }
    else {
      const h = hit(x, y), erase = e.button === 2 || st.tool === 'erase', add = e.shiftKey, band = (e.ctrlKey || e.metaKey || st.tool === 'select') && !h;
      if (erase) { const rub = (px: number, py: number) => { const q = hit(px, py); if (q) S().preview(drop(S().doc, new Set([q.n.id]))); }; rub(x, y); move = rub; up = () => { S().settle(base); S().set({ notes: new Set() }); }; }
      else if (band) { const keep = add ? st.notes : new Set<string>(), sx = b.scrollLeft, sy = b.scrollTop; if (!add) st.set({ notes: new Set() }); move = (px, py) => { v.box = { x: x + sx - b.scrollLeft, y: y + sy - b.scrollTop, x2: px, y2: py }; const a = tick(Math.min(v.box.x, px)), z = tick(Math.max(v.box.x, px)), ra = Math.floor((Math.min(v.box.y, py) - TOP + b.scrollTop) / rowH()), rz = Math.floor((Math.max(v.box.y, py) - TOP + b.scrollTop) / rowH()); S().set({ notes: new Set([...keep, ...trackNotes(S().doc, tr).filter((n) => n.t < z && n.t + n.d > a && rowOf(n.p) >= ra && rowOf(n.p) <= rz).map((n) => n.id)]) }); }; up = () => { v.box = null; v.dirty = true; }; }
      else if (h) {
        let ids = new Set(st.notes); if (add || ((e.ctrlKey || e.metaKey) && !h.edge)) { ids.has(h.n.id) ? ids.delete(h.n.id) : ids.add(h.n.id); st.set({ notes: ids }); } else { if (!ids.has(h.n.id)) ids = new Set([h.n.id]); st.set({ notes: ids }); }
        if (ids.has(h.n.id)) {
          let lastP = h.n.p, moved = false; v.last = h.n.p; if (!engine.playing) engine.preview(tr, [h.n.p], h.n.v, 0.35);
          if (h.edge) { const least = snap || 30; move = (px) => { const by = snapTo(h.n.t + h.n.d + (px - x) / v.zx, snap) - h.n.t - h.n.d; moved = true; S().preview(mapTrack(base, tr.id, (z) => ({ ...z, notes: z.notes.map((n) => (ids.has(n.id) ? { ...n, d: Math.max(Math.min(least, n.d), n.d + by) } : n)) }))); }; up = () => { if (moved) { S().settle(base); const n = curTrack().notes.find((k) => k.id === h.n.id); if (n) v.len = n.d; } }; }
          else { v.len = tr.kind === 'chords' ? v.len : h.n.d; const y0 = Math.floor((y - TOP + b.scrollTop) / rowH()); move = (px, py) => { if (!moved && Math.hypot(px - x, py - y) < 4) return; moved = true; const dt = tr.kind === 'chords' ? 0 : snapTo(h.n.t + (px - x) / v.zx, snap) - h.n.t, r = Math.floor((py - TOP + b.scrollTop) / rowH());
              if (tr.kind === 'drums') { const by = r - y0; S().preview(mapTrack(base, tr.id, (z) => ({ ...z, notes: z.notes.map((n) => { if (!ids.has(n.id)) return n; return { ...n, t: Math.max(0, n.t + dt), p: pitchAt(rowOf(n.p) + by) }; }) }))); return; }
              const dp = lock(clampP(h.n.p + y0 - r)) - h.n.p; let next = shiftSelected(base, dt, dp, ids); if (st.lock && tr.kind !== 'chords') next = mapTrack(next, tr.id, (z) => ({ ...z, notes: z.notes.map((n) => (ids.has(n.id) ? { ...n, p: lockPitch(n.p, key) } : n)) }));
              S().preview(next); if (tr.kind === 'chords') S().set({ notes: new Set([...ids].map((id) => { const [k, p] = id.split(':'); return `${k}:${clampP(+p + dp)}`; })) }); if (h.n.p + dp !== lastP) { lastP = h.n.p + dp; if (!engine.playing) engine.preview(tr, [lastP], h.n.v, 0.3); } }; up = () => { if (moved) S().settle(base); }; }
        }
      } else {
        const p = lock(pit(y)), tk = tick(x); v.last = p;
        if (tr.kind === 'chords') { const k = clipAt(base.clips, tk); if (!k?.clip.root) { st.say('Draw inside a chord to add a note to it, or select another track.'); } else { st.edit((d) => editChordNotes(d, (c2, l) => (c2.id === k.clip.id ? [...l, p] : l))); st.set({ notes: new Set([`${k.clip.id}:${p}`]) }); if (!engine.playing) engine.preview(tr, [p], k.clip.v, 0.4); } }
        else { const at = snap ? Math.floor(tk / snap) * snap : Math.round(tk), len = tr.kind === 'drums' ? snap || PPQ / 4 : Math.max(v.len, 30), n: NoteEv = { id: uid(), p, t: at, d: len, v: 0.8 }; let cur = n; const put = () => S().preview(mapTrack(base, tr.id, (z) => ({ ...z, notes: [...z.notes, cur] }))); put(); st.set({ notes: new Set([n.id]) }); if (!engine.playing) engine.preview(tr, [p], 0.8, 0.35);
          move = (px, py) => { const by = tick(px) - tk, np = lock(pit(py)); if (px - x > 6 && tr.kind !== 'drums') { cur = { ...cur, d: Math.max(snap || 30, snapTo(tick(px) - at + (snap || 0) / 2, snap)) }; v.len = cur.d; } void by; if (np !== cur.p) { cur = { ...cur, p: np }; v.last = np; if (!engine.playing) engine.preview(tr, [np], 0.8, 0.3); } put(); }; up = () => S().settle(base); }
      }
    }
    c.onpointermove = (m) => { const o = touches.get(m.pointerId); if (touches.size > 1 && o) { b.scrollLeft -= (m.clientX - o.x) / touches.size; b.scrollTop -= (m.clientY - o.y) / touches.size; touches.set(m.pointerId, { x: m.clientX, y: m.clientY }); return; } const r = rect(); move(m.clientX - r.left, m.clientY - r.top, m); v.dirty = true; };
    c.onpointerup = c.onpointercancel = (m) => { const multi = touches.size > 1; touches.delete(m.pointerId); if (touches.size) return; c.onpointermove = null; c.onpointerup = c.onpointercancel = null; if (!multi) up(); else v.box = null; };
  };
  const hover = (e: React.PointerEvent<HTMLCanvasElement>) => { if (e.buttons) return; const x = e.nativeEvent.offsetX, y = e.nativeEvent.offsetY, h = y > TOP && y < v.H - VEL && x > KEY ? hit(x, y) : null; e.currentTarget.style.cursor = h ? (h.edge ? 'ew-resize' : 'move') : y > v.H - VEL ? 'ns-resize' : x < KEY || y < TOP ? 'pointer' : 'crosshair'; };
  const tool = (id: Tool, n: string, l: string) => <IBtn n={n} label={l} on={s.tool === id} onClick={() => s.set({ tool: id })} />;
  return <section className="roll" aria-label="Piano roll">
    <div className="rtools">{!simple && <b style={{ color: t.color }}>{t.name}</b>}
      <span className="grp">{tool('draw', 'draw', 'Draw notes. Right-click erases.')}{tool('select', 'select', 'Select. Ctrl+drag also selects while drawing.')}{tool('erase', 'erase', 'Erase notes')}</span>
      {!simple && <><label title="Notes line up with this step. Hold Alt to ignore it.">Snap <select id="snap" value={s.snap} onChange={(e) => s.set({ snap: +e.target.value })}>{SNAPS.map(([n, k]) => <option key={n} value={k}>{n}</option>)}</select></label>
      {!chordsT && <button className="btn" disabled={!s.snap || !t.notes.length} title="Line up the selected notes, or all notes, with the snap step" onClick={() => s.edit((d) => mapTrack(d, t.id, (x) => ({ ...x, notes: quantize(x.notes, s.notes, s.snap) })))}>Quantize</button>}
      {chordsT && <button className="btn" title="Copy these notes to a new track, where you can also change their timing" onClick={() => chordsToTrack((notes, d) => ({ ...newTrack(t.inst, 'Chord notes', d.tracks.length, notes) }))}>Copy to new track</button>}</>}
      {!drums && <>{!simple && <label>Labels <select id="labels" value={s.labels} onChange={(e) => s.set({ labels: e.target.value as Labels })}><option value="names">Note names</option><option value="intervals">Intervals</option><option value="degrees">Scale degrees</option><option value="off">Off</option></select></label>}
      <label className="chk" title="Only allow notes from the scale"><input id="lock" type="checkbox" checked={s.lock} onChange={(e) => s.set({ lock: e.target.checked })} />{simple ? 'Stay in key' : 'Scale lock'}</label>{!simple && <label className="chk" title="Show other tracks’ notes as outlines"><input id="ghosts" type="checkbox" checked={s.ghosts} onChange={(e) => s.set({ ghosts: e.target.checked })} />Other tracks</label>}</>}
      {simple && <span className="tip">{chordsT ? 'Click a row inside a chord to add a note to it.' : 'Click to add a note, drag to move it, right-click to erase.'}</span>}
      <span className="grp end"><IBtn n="minus" label="Zoom out (Ctrl+wheel)" onClick={() => zoom(0.8)} /><IBtn n="plus" label="Zoom in (Ctrl+wheel)" onClick={() => zoom(1.25)} />{!simple && <><IBtn n="down" label="Shorter rows (Alt+wheel)" onClick={() => zoom(1, -2)} /><IBtn n="up" label="Taller rows (Alt+wheel)" onClick={() => zoom(1, 2)} /></>}</span></div>
    <div className="rbox" ref={box} onScroll={() => { v.dirty = true; }}><div ref={sp} className="spacer" /><canvas ref={cv} tabIndex={0} aria-label={`Piano roll for ${t.name}, ${trackNotes(s.doc, t).length} notes. Enter adds a note at the playhead. Arrow keys move selected notes.`} onPointerDown={down} onPointerMove={hover} onContextMenu={(e) => e.preventDefault()} onFocus={() => S().focus !== 'roll' && S().set({ focus: 'roll' })}
      onKeyDown={(e) => { if (e.key === 'Enter' && !chordsT) { const n: NoteEv = { id: uid(), p: drums ? 36 : s.lock ? lockPitch(v.last, keyOf(s.doc)) : v.last, t: snapTo(engine.now(), s.snap || 1), d: v.len, v: 0.8 }; s.edit((d) => mapTrack(d, t.id, (x) => ({ ...x, notes: [...x.notes, n] }))); s.set({ notes: new Set([n.id]) }); engine.preview(t, [n.p]); } }} /></div>
  </section>;
}
