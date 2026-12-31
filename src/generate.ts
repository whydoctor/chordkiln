import { Genre, genre } from './genres';
import { rekey, voicings, emptyDoc, Role, Clip, Doc, NoteEv, PPQ, Track, barTicks, beatTicks, chordOf, clipAt, clipsEnd, keyOf, mapTrack, newClip, newTrack, songEnd, uid } from './model';
import { Chord, chordNotes, diatonic, quality } from './theory/chords';
import { Key, chroma, mod12, scaleChromas } from './theory/scales';
import { scoreMove } from './theory/suggest';

export interface GenOptions { bars: number; chords: boolean; melody: boolean; bass: boolean; arp: boolean; drums: boolean; style: string; append: boolean; play: boolean; /** Tempo for the next roll; null keeps the song's own. */ /** Give the parts the genre's instruments, unless they already have them. */ sounds?: boolean; /** Parts to empty because the chosen genre doesn't use them. */ clear?: Role[]; bpm?: number | null; mood?: string; /** Key for the next roll; null keeps the song's own. */ key?: Key | null }
export type Rng = () => number;
const pickW = <T,>(l: T[], w: (x: T) => number, r: Rng): T => { const ws = l.map(w), sum = ws.reduce((a, b) => a + b, 0); let k = r() * sum; for (let i = 0; i < l.length; i++) if ((k -= ws[i]) <= 0) return l[i]; return l[l.length - 1]; };
const one = <T,>(l: T[], r: Rng) => l[Math.floor(r() * l.length)];

/** A chain of in-key chords. Strong moves are likelier, but nothing is ruled out. */
function chain(key: Key, n: number, r: Rng): Chord[] {
  const rich = r(), rows = diatonic(key).filter((x) => x.chords.length);
  const options = rows.map((row) => {
    const by = (g: string[]) => row.chords.filter((c) => g.includes(quality(c.q).group) && c.q !== '5');
    const plain = by(['triad']), seven = by(['seventh']), color = [...by(['ninth', 'added']), ...by(['sus']).filter((c) => ['sus2', 'sus4'].includes(c.q))];
    return () => { const pool = rich < 0.35 ? plain : rich < 0.7 ? seven : r() < 0.45 ? color : seven; const l = [pool, plain, seven, color, row.chords].find((x) => x.length)!; return one(l, r); };
  });
  const out: Chord[] = [];
  for (let i = 0; i < n; i++) {
    const all = options.map((f) => f()), prev = out[i - 1];
    if (!prev) { out.push(r() < 0.7 ? all[0] : one(all.filter((c) => quality(c.q).tone !== 'dim'), r) ?? all[0]); continue; }
    const next = all.filter((c) => chroma(c.root) !== chroma(prev.root));
    out.push(pickW(next.length ? next : all, (c) => Math.exp(0.4 * scoreMove(prev, c, key).score) * (quality(c.q).tone === 'dim' ? 0.25 : 1) * (out.some((o) => chroma(o.root) === chroma(c.root)) ? 0.55 : 1), r));
  }
  return out;
}
function makeChords(d: Doc, bars: number, r: Rng, style: Partial<Clip>): Clip[] {
  const bar = barTicks(d), beat = beatTicks(d), half = Math.ceil(d.num / 2) * beat;
  const phrase = bars >= 8 ? 4 : bars, lens: number[] = [];
  for (let b = 0; b < phrase; ) {
    if (phrase - b >= 2 && phrase > 2 && r() < 0.15) { lens.push(bar * 2); b += 2; }
    else { if (d.num > 1 && (phrase === 1 || r() < 0.2)) lens.push(half, bar - half); else lens.push(bar); b++; }
  }
  const base = chain(keyOf(d), lens.length, r), out: Clip[] = []; let left = bars * bar, round = 0;
  while (left > 0) { // longer ideas repeat the phrase, with a fresh ending every second time
    const now = round % 2 ? [...base.slice(0, -1), ...chain(keyOf(d), 3, r).slice(-1)] : base;
    if (now.length > 1 && round % 2 && chroma(now[now.length - 1].root) === chroma(now[now.length - 2].root)) now[now.length - 1] = base[base.length - 1];
    for (let i = 0; i < lens.length && left > 0; i++) { const len = Math.min(lens[i], left); out.push(newClip(now[i], len, style)); left -= len; }
    round++;
  }
  return out;
}
/** Chords from a genre's scale-degree progressions. Falls back to a free chain when the scale has no seventh degree. */
function genreChords(d: Doc, bars: number, r: Rng, g: Genre, style: Partial<Clip>): Clip[] {
  const key = keyOf(d), rows = diatonic(key); if (rows.length !== 7) return makeChords(d, bars, r, style);
  const minor = chordNotes(rows[0].chords.find((c) => ['maj', 'min', 'dim', 'aug'].includes(c.q)) ?? rows[0].chords[0]).some((n) => mod12(chroma(n) - key.tonic) === 3);
  const degs = one(minor ? g.minor : g.major, r).split(' ').map((x) => +x - 1), type = () => one(g.types, r);
  const make = (deg: number): Chord => { const l = rows[deg].chords, want = type(), hit = l.filter((c) => (want === 'power' ? c.q === '5' : quality(c.q).group === want && c.q !== '5')), plain = l.filter((c) => quality(c.q).group === 'triad' && c.q !== '5'); return one(hit.length ? hit : plain.length ? plain : l, r); };
  const phrase = degs.map(make), rate = degs.length * g.rate > bars ? 1 : g.rate, out: Clip[] = [], bar = barTicks(d);
  for (let b = 0, i = 0; b < bars; b += rate, i++) { const round = Math.floor(i / phrase.length), at = i % phrase.length; out.push(newClip(round % 2 && r() < 0.25 ? make(degs[at]) : phrase[at], Math.min(rate, bars - b) * bar, style)); }
  return out;
}
interface Tune { dense: number; step: 8 | 16; lo: number }
function makeMelody(d: Doc, from: number, bars: number, r: Rng, tune: Tune = { dense: 0.25 + r() * 0.45, step: 8, lo: 60 }): NoteEv[] {
  const key = keyOf(d), sc = scaleChromas(key), step = tune.step === 16 ? PPQ / 4 : PPQ / 2, bar = barTicks(d), n = Math.max(1, Math.round(bar / step)), beat = beatTicks(d), dense = tune.dense;
  const pool: number[] = []; for (let p = tune.lo; p <= tune.lo + 22; p++) if (sc.has(p % 12)) pool.push(p);
  const rhythm = () => { const l: number[] = []; for (let i = 0; i < n; i++) if (r() < (i === 0 ? Math.max(0.4, Math.min(0.85, dense * 3)) : (i * step) % beat === 0 ? dense + 0.25 : dense)) l.push(i); return l.length ? l : [0]; };
  const motif = () => { const at = rhythm(); return at.map((i) => ({ i, by: pickW([-2, -1, 0, 1, 2, 3, -3], (x) => [3, 5, 1.5, 5, 3, 1, 1][[-2, -1, 0, 1, 2, 3, -3].indexOf(x)], r) })); };
  const A = motif(), B = motif(), out: NoteEv[] = []; let at = Math.floor(pool.length * (0.35 + r() * 0.3));
  const total = bars * bar;
  for (let b = 0; b < bars; b++) {
    const m = b % 4 === 2 || (b % 4 === 3 && r() < 0.5) ? B : A;
    for (const x of m) {
      const t = b * bar + x.i * step; if (t >= total) continue;
      const mid = pool.length / 2; at += x.by + (r() < 0.2 ? one([-1, 1], r) : 0); if (at > mid + 5) at -= 3; if (at < mid - 6) at += 3; at = Math.max(0, Math.min(pool.length - 1, at));
      const h = clipAt(d.clips, from + t), ch = h && chordOf(h.clip);
      if (ch && ((x.i * step) % beat === 0 || r() < 0.3)) { const tones = new Set(chordNotes(ch).map(chroma)); let best = -1; pool.forEach((p, i) => { if (tones.has(p % 12) && (best < 0 || Math.abs(i - at) < Math.abs(best - at))) best = i; }); if (best >= 0) at = best; }
      out.push({ id: uid(), p: pool[at], t: from + t, d: step, v: Math.min(1, (x.i === 0 ? 0.82 : 0.7) + r() * 0.12) });
    }
  }
  out.forEach((x, i) => { const gap = (out[i + 1]?.t ?? from + total) - x.t; x.d = r() < 0.25 && gap > step ? gap - step : Math.min(gap, bar); });
  return out;
}
function makeBass(d: Doc, from: number, bars: number, r: Rng): NoteEv[] {
  const bar = barTicks(d), beat = beatTicks(d), step = PPQ / 2, end = from + bars * bar, out: NoteEv[] = [], style = one(['held', 'pulse', 'octave', 'fifth', 'push'], r);
  const seg: { a: number; b: number; ch: Chord }[] = [];
  for (let t = from; t < end; ) { const h = clipAt(d.clips, t), next = h ? Math.min(end, h.start + h.clip.d) : end, ch = h ? chordOf(h.clip) : clipsEnd(d.clips) <= t ? (diatonic(keyOf(d))[0].chords[0] ?? null) : null; if (ch) seg.push({ a: t, b: next, ch }); t = next; }
  const put = (p: number, t: number, dur: number, b: number, v: number) => { if (t < b) out.push({ id: uid(), p, t, d: Math.min(dur, b - t), v }); };
  for (const s of seg) {
    const root = 28 + mod12(chroma(s.ch.bass ?? s.ch.root) - 4), fifth = chordNotes(s.ch)[quality(s.ch.q).ivs.findIndex((i) => i.startsWith('5'))], hi = fifth ? root + mod12(chroma(fifth) - root) : root + 12;
    for (let m = s.a; m < s.b; m += bar) {
      const e = Math.min(s.b, m + bar), half = Math.ceil(d.num / 2) * beat;
      if (style === 'held') put(root, m, bar, e, 0.85);
      else if (style === 'pulse') for (let t = m; t < e; t += step) put(root, t, step * 0.8, e, (t - m) % beat ? 0.66 : 0.82);
      else if (style === 'octave') for (let t = m, i = 0; t < e; t += step, i++) put(root + (i % 2 ? 12 : 0), t, step * 0.8, e, i % 2 ? 0.66 : 0.84);
      else if (style === 'fifth') { put(root, m, half, e, 0.86); put(hi, m + half, bar - half, e, 0.74); }
      else { put(root, m, step * 3, e, 0.88); put(root, m + step * 3, step, e, 0.68); put(root, m + step * 4, step * 2, e, 0.8); put(r() < 0.5 ? hi : root + 12, m + step * 6, step * 2, Math.min(e, m + bar), 0.7); }
    }
  }
  return out.map((x) => ({ ...x, t: Math.round(x.t), d: Math.round(x.d) }));
}
function makeDrums(d: Doc, from: number, bars: number, r: Rng): NoteEv[] {
  const bar = barTicks(d), beat = beatTicks(d), step = PPQ / 2, n = Math.round(bar / step), out: NoteEv[] = [], four = r() < 0.35, eighth = d.den >= 8;
  const kicks = Array.from({ length: n }, (_, i) => i === 0 || (four && (i * step) % PPQ === 0) || (!four && r() < 0.22)), back = (i: number) => (eighth ? i === Math.round(n / 2) : ((i * step) / beat) % 2 === 1), open = r() < 0.5;
  const hit = (p: number, t: number, v: number) => out.push({ id: uid(), p, t: from + t, d: PPQ / 4, v });
  for (let b = 0; b < bars; b++) for (let i = 0; i < n; i++) {
    const t = b * bar + i * step, last = b === bars - 1 && bars > 1 && i >= n - 2;
    if (kicks[i] && (four || !back(i))) hit(36, t, i ? 0.8 : 0.92);
    if (back(i) || (last && r() < 0.7)) hit(38, t, last && !back(i) ? 0.66 : 0.86);
    if (open && i === n - 1) hit(46, t, 0.48); else hit(42, t, (i * step) % beat ? 0.44 : 0.6);
  }
  return out;
}
/** What the chord at a tick offers a bass or arp line. Past the last chord, the key's first chord stands in. */
function harmony(d: Doc, t: number, end: number): { ch: Chord | null; until: number; voiced: number[] } {
  const h = clipAt(d.clips, t); if (h) return { ch: chordOf(h.clip), until: Math.min(end, h.start + h.clip.d), voiced: voicings(d)[h.i].notes };
  const ch = diatonic(keyOf(d))[0].chords[0] ?? null; return { ch, until: end, voiced: ch ? chordNotes(ch).map((n) => 60 + chroma(n)) : [] };
}
/** Reads a sixteenth-step pattern: calls hit for each note with its start and held length. */
function steps(d: Doc, from: number, bars: number, pat: string, hit: (c: string, t: number, len: number) => void) {
  const u = PPQ / 4, n = Math.round(barTicks(d) / u);
  for (let b = 0; b < bars; b++) for (let i = 0; i < n; i++) { const c = pat[i % 16]; if (c === '.' || c === '-') continue; let k = 1; while (i + k < n && pat[(i + k) % 16] === '-') k++; hit(c, from + b * barTicks(d) + i * u, k * u); }
}
function genreBass(d: Doc, from: number, bars: number, r: Rng, pat: string): NoteEv[] {
  const end = from + bars * barTicks(d), out: NoteEv[] = [];
  if (pat === 'walk') {
    const sc = scaleChromas(keyOf(d)), pool: number[] = []; for (let p = 29; p <= 53; p++) if (sc.has(p % 12)) pool.push(p);
    const near = (c: number, p: number) => pool.reduce((a, x, i) => (x % 12 === c && (a < 0 || Math.abs(x - p) < Math.abs(pool[a] - p)) ? i : a), -1), beat = PPQ; let at = near(chroma(harmony(d, from, end).ch?.root ?? 'C'), 38), dir = 1;
    for (let t = from; t < end; t += beat) {
      const h = harmony(d, t, end); if (!h.ch) continue; const prev = t > from ? harmony(d, t - 1, end) : null, root = chroma(h.ch.root);
      if (!prev || prev.until <= t) { const k = near(root, pool[Math.max(0, at)]); if (k >= 0) at = k; dir = pool[at] > 42 ? -1 : pool[at] < 34 ? 1 : r() < 0.5 ? 1 : -1; }
      else if (t + beat >= h.until && h.until < end) { const nx = harmony(d, h.until, end).ch, k = nx ? near(chroma(nx.root), pool[at]) : -1; if (k >= 0) at = Math.max(0, Math.min(pool.length - 1, k + (r() < 0.5 ? 1 : -1))); }
      else { const next = at + dir * (r() < 0.35 ? 2 : 1); if (next < 0 || next >= pool.length) dir = -dir; at = Math.max(0, Math.min(pool.length - 1, at + dir * (r() < 0.35 ? 2 : 1))); }
      out.push({ id: uid(), p: pool[at], t, d: Math.min(beat - 30, end - t), v: 0.72 + r() * 0.14 });
    }
    return out;
  }
  steps(d, from, bars, pat, (c, t, len) => {
    const h = harmony(d, t, end); if (!h.ch) return; const root = 28 + mod12(chroma(h.ch.bass ?? h.ch.root) - 4), fifth = chordNotes(h.ch)[quality(h.ch.q).ivs.findIndex((i) => i.startsWith('5'))], up = c.toUpperCase();
    out.push({ id: uid(), p: up === 'O' ? root + 12 : up === 'F' && fifth ? root + mod12(chroma(fifth) - root) : root, t, d: Math.max(30, Math.min(len, h.until - t) - (len <= PPQ / 4 ? 12 : 0)), v: c === up ? 0.86 : 0.66 });
  });
  return out;
}
const ANY_ARP = ['0.2.1.2.3.2.1.2.', '0123210101232101', '0.1.2.1.0.1.2.1.', '3210321032103210', '..*...*...*...*.', '*..*..*...*..*..'];
function makeArp(d: Doc, from: number, bars: number, pat: string, lo: number): NoteEv[] {
  const end = from + bars * barTicks(d), out: NoteEv[] = [];
  steps(d, from, bars, pat, (c, t, len) => {
    const h = harmony(d, t, end); if (!h.ch) return; const dur = Math.max(30, Math.min(len, h.until - t) - 14), beat = (t - from) % PPQ === 0;
    if (c === '*') { const top = h.voiced.length > 4 ? h.voiced.slice(-4) : h.voiced, shift = 12 * Math.round((lo + 6 - top.reduce((a, b) => a + b, 0) / (top.length || 1)) / 12); top.forEach((p) => out.push({ id: uid(), p: Math.max(21, Math.min(108, p + shift)), t, d: dur, v: beat ? 0.78 : 0.7 })); return; }
    const tones = [...new Set(chordNotes(h.ch).map((n) => lo + mod12(chroma(n) - lo)))].sort((a, b) => a - b), k = +c; out.push({ id: uid(), p: tones[k % tones.length] + 12 * Math.floor(k / tones.length), t, d: dur, v: beat ? 0.76 : 0.62 });
  });
  return out;
}
function genreDrums(d: Doc, from: number, bars: number, r: Rng, g: NonNullable<Genre['drums']>): NoteEv[] {
  const kit = one(g.pat, r), bar = barTicks(d), u = PPQ / 4, last = from + (bars - 1) * bar, out: NoteEv[] = [], fill = g.fill && bars > 1 && r() < 0.8, fillAt = last + bar - 4 * u;
  for (const [p, pat] of Object.entries(kit)) steps(d, from, bars, pat, (c, t) => { if (fill && t >= fillAt && +p !== 36) return; out.push({ id: uid(), p: +p, t, d: u, v: Math.min(1, (c === 'x' ? 0.86 : c === 'o' ? 0.6 : 0.36) + r() * 0.06) }); });
  if (fill) [38, 38, one([38, 50], r), one([38, 45], r)].forEach((p, i) => { if (i % 2 === 0 || r() < 0.7) out.push({ id: uid(), p, t: fillAt + i * u, d: u, v: 0.6 + i * 0.09 }); });
  return out.sort((a, b) => a.t - b.t);
}
/** Delays every second step for a swung feel, without running past the end. */
function swing(l: NoteEv[], g: Genre | null, from: number, end: number): NoteEv[] {
  const w = g?.swing; if (!w) return l; const u = w.step === 8 ? PPQ / 2 : PPQ / 4;
  return l.map((x) => { const k = (x.t - from) / u; if (k % 2 !== 1) return x; const t = x.t + w.by; return { ...x, t, d: Math.max(20, Math.min(x.d - w.by > 60 ? x.d - w.by : x.d, end - t)) }; });
}
/** Finds the track for a part, or adds one. */
function lane(d: Doc, part: Role, g: Genre | null): [Doc, Track] {
  const t = d.tracks.find((x) => x.role === part) ?? d.tracks.find((x) => !x.role && (part === 'drums' ? x.kind === 'drums' : x.kind === 'notes' && (part === 'arp' ? /^(arp|stabs)/i.test(x.name) : part === 'bass' ? x.inst === 'bass' || /^bass/i.test(x.name) : x.inst === 'lead' || /^(lead|melody)/i.test(x.name))));
  if (t) return [d, t];
  const plain = { melody: ['lead', 'Lead'], bass: ['bass', 'Bass'], arp: ['pluck', 'Arp'], drums: ['drums', 'Drums'] }[part], s = g?.[part], sound = s && 'inst' in s ? s : { inst: plain[0], name: plain[1] };
  const n: Track = { ...dress(newTrack(sound.inst, sound.name, d.tracks.length), s), role: part, ...(g ? { style: g.id } : {}) };
  return [{ ...d, tracks: [...d.tracks, n] }, n];
}
const dress = (t: Track, s?: { vol?: number; pan?: number; params?: object }): Track => ({ ...t, vol: s?.vol ?? t.vol, pan: s?.pan ?? t.pan, params: { ...t.params, ...s?.params } });
/** Writes a new idea into the chosen parts. Every chord and melodic note stays in the project's key. */
export function generate(doc: Doc, o: GenOptions, style: Partial<Clip> = {}, r: Rng = Math.random): { doc: Doc; from: number; to: number } {
  const bars = Math.max(1, Math.min(64, Math.round(o.bars))), from = o.append ? songEnd(doc) : 0, to = from + bars * barTicks(doc); let d = o.bpm && o.bpm !== doc.bpm ? { ...doc, bpm: o.bpm } : doc; if (o.key) d = rekey(d, o.key);
  const g = genre(o.style), end = to; if (g) style = { ...style, voicing: g.voicing, oct: g.oct ?? style.oct ?? 4 };
  const outfit = (t: Track, s: { inst?: string; name?: string; vol?: number; pan?: number; params?: object } | undefined): Track => { if (!g || !o.sounds || !s || t.style === g.id) return t; const f = t.kind === 'drums' ? newTrack('drums', 'Drums', 0) : newTrack(s.inst!, s.name!, 0); return { ...dress({ ...t, inst: f.inst, name: f.name, params: f.params, vol: f.vol, pan: 0 }, s), style: g.id }; };
  if (o.chords && g) d = { ...d, tracks: d.tracks.map((t) => (t.kind === 'chords' ? outfit(t, g.chords) : t)) };
  if (o.chords) { const gap = from - clipsEnd(d.clips), keep = o.append ? [...d.clips, ...(gap > 0 ? [newClip(null, gap)] : [])] : []; d = { ...d, clips: [...keep, ...(g ? genreChords(d, bars, r, g, style) : makeChords(d, bars, r, style))] }; }
  if (o.clear?.length && !o.append) d = { ...d, tracks: d.tracks.map((t) => (o.clear!.some((c) => t.role === c || (!t.role && (c === 'drums' ? t.kind === 'drums' : c === 'arp' && /^(arp|stabs)/i.test(t.name)))) ? { ...t, notes: [] } : t)) };
  for (const part of ['melody', 'bass', 'arp', 'drums'] as const) {
    if (!o[part]) continue;
    const [d2, t] = lane(d, part, g);
    const raw = part === 'melody' ? makeMelody(d2, from, bars, r, g ? { ...g.melody, dense: g.melody.dense * (0.8 + r() * 0.4) } : undefined)
      : part === 'bass' ? (g ? genreBass(d2, from, bars, r, one(g.bass.pat, r)) : makeBass(d2, from, bars, r))
      : part === 'arp' ? makeArp(d2, from, bars, one(g?.arp?.pat ?? ANY_ARP, r), g?.arp?.lo ?? 60)
      : g?.drums ? genreDrums(d2, from, bars, r, g.drums) : makeDrums(d2, from, bars, r);
    const made = swing(raw, g, from, end);
    d = mapTrack(d2, t.id, (x) => ({ ...outfit(x, g?.[part]), role: part, notes: o.append ? [...x.notes, ...made] : made }));
  }
  if (o.play) d = { ...d, loop: { on: true, a: from, b: to } };
  return { doc: d, from, to };
}

/** A complete new project in a genre: tempo, scale, sounds and every part it calls for. */
export function fromGenre(id: string, bars: number, r: Rng = Math.random, bpm?: number): { doc: Doc; opts: Pick<GenOptions, 'style' | 'bars' | 'chords' | 'melody' | 'bass' | 'arp' | 'drums'> } {
  const g = genre(id)!, d = emptyDoc(`${g.name} idea`), opts = { style: id, bars, chords: true, melody: true, bass: true, arp: !!g.arp, drums: !!g.drums };
  d.bpm = bpm ?? g.bpm; d.tonic = Math.floor(r() * 12); d.scale = one(g.scales, r);
  const chords = newTrack(g.chords.inst, g.chords.name, 0); d.tracks = [{ ...dress(chords, g.chords), kind: 'chords', style: id }];
  return { doc: { ...generate(d, { ...opts, append: false, play: true }, {}, r).doc, made: { style: id, mood: null } }, opts };
}
