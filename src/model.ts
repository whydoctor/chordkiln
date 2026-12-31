import { Chord, diatonic, inKey, quality } from './theory/chords';
import { Key, chroma, mod12, scaleChromas, scaleNotes, spell } from './theory/scales';
import { Voicing, smoothest, voice } from './theory/voicing';
import { DEFAULTS, Params } from './presets';

export const PPQ = 480;
export const SCHEMA = 1;
export interface NoteEv { id: string; p: number; t: number; d: number; v: number }
/** Chords run back to back. root === null is a rest. inv === null lets smooth voicing choose. */
export interface Clip { id: string; d: number; root: string | null; q: string; bass: string | null; inv: number | null; voicing: Voicing; oct: number; v: number; custom: number[] | null }
export interface Track { id: string; name: string; kind: 'chords' | 'notes' | 'drums'; color: string; inst: string; params: Params; vol: number; pan: number; mute: boolean; solo: boolean; ch: number; notes: NoteEv[]; /** Which generated part this track holds. */ role?: Role; /** The genre whose sound it was last given. */ style?: string }
export type Role = 'melody' | 'bass' | 'arp' | 'drums'
export interface Doc { schema: number; id: string; name: string; tonic: number; scale: string; bpm: number; num: number; den: number; smooth: boolean; bassNote: boolean; /** Repeats the whole song. a and b are left over from an earlier version. */ loop: { on: boolean; a: number; b: number }; clips: Clip[]; tracks: Track[]; /** What the last generated idea was based on. */ made?: { style: string; mood: string | null } }

let n = 0;
export const uid = () => Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6);
export const keyOf = (d: Doc): Key => ({ tonic: d.tonic, scale: d.scale });
export const beatTicks = (d: Pick<Doc, 'den'>) => (PPQ * 4) / d.den;
export const barTicks = (d: Pick<Doc, 'num' | 'den'>) => beatTicks(d) * d.num;
export const COLORS = ['#b096ff', '#ff8acb', '#45dcc3', '#ffd95a', '#63b5ff', '#b0e85c', '#ff8c9e'];
/** Colors from before the redesign; saved songs that use them get the new match. */
const OLD = ['#d98a4e', '#8fb3c9', '#74b89f', '#d3b356', '#c97a8d', '#a99bd0', '#b7b1a6'];

export const newClip = (c: Chord | null, d: number, o: Partial<Clip> = {}): Clip => ({ id: uid(), d, root: c?.root ?? null, q: c?.q ?? 'maj', bass: c?.bass ?? null, inv: null, voicing: 'close', oct: 4, v: 0.75, custom: null, ...o });
export const newTrack = (inst: string, name: string, i: number, notes: NoteEv[] = []): Track => ({ id: uid(), name, kind: inst === 'drums' ? 'drums' : 'notes', color: COLORS[i % COLORS.length], inst, params: { ...DEFAULTS[inst].params }, vol: DEFAULTS[inst].vol, pan: 0, mute: false, solo: false, ch: inst === 'drums' ? 10 : (i % 15) + 1 >= 10 ? (i % 15) + 2 : (i % 15) + 1, notes });
export function emptyDoc(name = 'Untitled'): Doc {
  const chords: Track = { ...newTrack('piano', 'Chords', 0), kind: 'chords' };
  return { schema: SCHEMA, id: uid(), name, tonic: 0, scale: 'major', bpm: 100, num: 4, den: 4, smooth: true, bassNote: false, loop: { on: false, a: 0, b: PPQ * 16 }, clips: [], tracks: [chords, newTrack('lead', 'Lead', 1), newTrack('bass', 'Bass', 2)] };
}

export const starts = (clips: Clip[]) => { let t = 0; return clips.map((c) => { const s = t; t += c.d; return s; }); };
export const clipsEnd = (clips: Clip[]) => clips.reduce((a, c) => a + c.d, 0);
export function clipAt(clips: Clip[], tick: number): { clip: Clip; start: number; i: number } | null {
  let t = 0;
  for (let i = 0; i < clips.length; i++) { if (tick >= t && tick < t + clips[i].d) return { clip: clips[i], start: t, i }; t += clips[i].d; }
  return null;
}
export const chordOf = (c: Clip): Chord | null => (c.root ? { root: c.root, q: c.q, bass: c.bass } : null);

export interface Voiced { notes: number[]; inversion: number }
let memo: { clips: Clip[]; s: boolean; b: boolean; out: Voiced[]; evs: NoteEv[] } | null = null;
function derive(d: Doc) {
  if (memo && memo.clips === d.clips && memo.s === d.smooth && memo.b === d.bassNote) return memo;
  let prev: number[] | null = null;
  const out = d.clips.map((c): Voiced => {
    const ch = chordOf(c);
    if (!ch) return { notes: [], inversion: 0 };
    if (c.custom) { prev = c.custom; return { notes: c.custom, inversion: c.inv ?? 0 }; }
    const r: Voiced = c.inv === null && d.smooth && !ch.bass ? smoothest(ch, c.voicing, c.oct, prev) : { notes: voice(ch, c.voicing, c.inv ?? 0, c.oct), inversion: c.inv ?? 0 };
    prev = r.notes;
    if (!d.bassNote) return r;
    const low = 36 + mod12(chroma(ch.bass ?? ch.root));
    return { notes: [...new Set([low, ...r.notes])].sort((a, b) => a - b), inversion: r.inversion };
  });
  const st = starts(d.clips);
  const evs = d.clips.flatMap((c, i) => out[i].notes.map((p) => ({ id: `${c.id}:${p}`, p, t: st[i], d: c.d, v: c.v })));
  return (memo = { clips: d.clips, s: d.smooth, b: d.bassNote, out, evs });
}
export const voicings = (d: Doc) => derive(d).out;
export const trackNotes = (d: Doc, t: Track): NoteEv[] => (t.kind === 'chords' ? derive(d).evs : t.notes);

export function songEnd(d: Doc): number {
  const last = Math.max(clipsEnd(d.clips), ...d.tracks.flatMap((t) => t.notes.map((x) => x.t + x.d)), 0);
  const bar = barTicks(d);
  return Math.ceil(last / bar) * bar;
}
export const audible = (d: Doc, t: Track) => !t.mute && (t.solo || !d.tracks.some((x) => x.solo));

// ---- edits: each returns a new document ----
export const mapTrack = (d: Doc, id: string, f: (t: Track) => Track): Doc => ({ ...d, tracks: d.tracks.map((t) => (t.id === id ? f(t) : t)) });
export const mapClips = (d: Doc, ids: Set<string>, f: (c: Clip) => Clip): Doc => ({ ...d, clips: d.clips.map((c) => (ids.has(c.id) ? f(c) : c)) });
export const insertClips = (d: Doc, at: number, cs: Clip[]): Doc => ({ ...d, clips: [...d.clips.slice(0, at), ...cs, ...d.clips.slice(at)] });
export function moveClips(d: Doc, ids: Set<string>, at: number): Doc {
  const moving = d.clips.filter((c) => ids.has(c.id)), before = d.clips.slice(0, at).filter((c) => !ids.has(c.id)), after = d.clips.slice(at).filter((c) => !ids.has(c.id));
  return { ...d, clips: [...before, ...moving, ...after] };
}
export function splitClip(d: Doc, id: string, snap = PPQ / 4): Doc {
  return { ...d, clips: d.clips.flatMap((c) => { if (c.id !== id || c.d < snap * 2) return [c]; const h = Math.max(snap, Math.round(c.d / 2 / snap) * snap); return [{ ...c, d: h }, { ...c, id: uid(), d: c.d - h }]; }) };
}
export function transposeClips(d: Doc, ids: Set<string>, by: number): Doc {
  const k = keyOf(d);
  return mapClips(d, ids, (c) => (!c.root ? c : { ...c, root: spell(chroma(c.root) + by, k), bass: c.bass && spell(chroma(c.bass) + by, k), custom: c.custom && (c.custom.every((p) => p + by >= 21 && p + by <= 108) ? c.custom.map((p) => p + by) : c.custom.map((p) => p + by - 12 * Math.sign(by))) }));
}
/** Gives notes new pitches, moving the whole part by octaves if repeated key changes have carried it out of a comfortable range. */
function settle(l: NoteEv[], to: number[]): NoteEv[] {
  if (!l.length) return l; const was = l.reduce((a, x) => a + x.p, 0) / l.length, mean = to.reduce((a, b) => a + b, 0) / to.length, lo = Math.min(...to), hi = Math.max(...to); let k = 0;
  if (mean > 84 && mean > was) k = -12; else if (mean < 32 && mean < was) k = 12;
  while (hi + k > 108 && lo + k - 12 >= 21) k -= 12; while (lo + k < 21 && hi + k + 12 <= 108) k += 12;
  return l.map((x, i) => ({ ...x, p: clampP(to[i] + k) }));
}
/** Changes key. With move on, chords and melodic notes travel by the shortest distance; drums stay put. */
export function setKey(d: Doc, key: Key, move: boolean): Doc {
  let by = move ? mod12(key.tonic - d.tonic) : 0; if (by > 6) by -= 12;
  const next = { ...d, tonic: mod12(key.tonic), scale: key.scale };
  const out = transposeClips(next, new Set(d.clips.map((c) => c.id)), by);
  if (!by) return out;
  return { ...out, tracks: out.tracks.map((t) => (t.kind === 'drums' ? t : { ...t, notes: settle(t.notes, t.notes.map((x) => x.p + by)) })) };
}
/**
 * Moves the whole song into another key and scale. Each in-key note keeps its scale degree, so a major tune
 * becomes its minor version rather than clashing. Hand-made voicings are rebuilt.
 */
export function rekey(d: Doc, key: Key): Doc {
  const old = keyOf(d); if (old.tonic === key.tonic && old.scale === key.scale) return d;
  let by = mod12(key.tonic - old.tonic); if (by > 6) by -= 12;
  const a = scaleNotes(old).map((n) => mod12(chroma(n) - old.tonic)), b = scaleNotes(key).map((n) => mod12(chroma(n) - key.tonic));
  const shift = (c: number) => { const i = a.indexOf(mod12(c - old.tonic)); return i >= 0 && a.length === b.length ? by + b[i] - a[i] : null; };
  const pitch = (p: number) => { const s = shift(mod12(p)); return s === null ? lockPitch(p + by, key) : p + s; };
  const pc = (n: string) => spell(chroma(n) + (shift(chroma(n)) ?? by), key), rows = diatonic(key);
  const clips = d.clips.map((c) => {
    if (!c.root) return c; const was = inKey({ root: c.root, q: c.q }, old), root = pc(c.root), row = rows.find((r) => chroma(r.root) === chroma(root)); let q = c.q;
    if (was && row && !row.chords.some((x) => x.q === q)) { const like = (g: string) => row.chords.find((x) => quality(x.q).group === g && x.q !== '5'); q = (like(quality(q).group) ?? like(quality(q).ivs.length > 3 ? 'seventh' : 'triad') ?? like('triad') ?? row.chords[0])?.q ?? q; }
    return { ...c, root, q, bass: c.bass && pc(c.bass), custom: null };
  });
  return { ...d, tonic: mod12(key.tonic), scale: key.scale, clips, tracks: d.tracks.map((t) => (t.kind === 'drums' ? t : { ...t, notes: settle(t.notes, t.notes.map((x) => pitch(x.p))) })) };
}
export const clampP = (p: number) => Math.max(21, Math.min(108, p));
export const snapTo = (t: number, s: number) => (s ? Math.round(t / s) * s : Math.round(t));
export const quantize = (l: NoteEv[], ids: Set<string>, s: number) => (s ? l.map((x) => (ids.size && !ids.has(x.id) ? x : { ...x, t: snapTo(x.t, s), d: Math.max(s, snapTo(x.d, s)) })) : l);
/** Moves notes together, stopping the whole group at the edges. */
export function moveNotes(l: NoteEv[], ids: Set<string>, dt: number, dp: number): NoteEv[] {
  const sel = l.filter((x) => ids.has(x.id)); if (!sel.length) return l;
  dt = Math.max(dt, -Math.min(...sel.map((x) => x.t)));
  dp = Math.max(21 - Math.min(...sel.map((x) => x.p)), Math.min(108 - Math.max(...sel.map((x) => x.p)), dp));
  return l.map((x) => (ids.has(x.id) ? { ...x, t: x.t + dt, p: x.p + dp } : x));
}
export function lockPitch(p: number, key: Key): number {
  const s = scaleChromas(key);
  for (const o of [0, -1, 1, -2, 2, -3, 3]) if (s.has(mod12(p + o)) && p + o >= 21 && p + o <= 108) return p + o;
  return p;
}
export type PitchRole = 'root' | 'chord' | 'ext' | 'scale' | 'out';
export function pitchRole(p: number, chord: Chord | null, key: Key, sc = scaleChromas(key)): PitchRole {
  const c = mod12(p);
  if (chord) {
    const by = mod12(c - chroma(chord.root));
    if (by === 0) return 'root';
    const iv = quality(chord.q).ivs.find((i) => mod12(chroma(chord.root) + ivSemis(i)) === c);
    if (iv) return parseInt(iv, 10) > 7 ? 'ext' : 'chord';
  }
  return sc.has(c) ? 'scale' : 'out';
}
import { semis as ivSemis } from './theory/scales';

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number, dflt: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt);
/** Reads a project file defensively: missing or damaged fields fall back to safe values. */
export function parseDoc(raw: unknown): Doc {
  if (!isObj(raw) || !Array.isArray(raw.tracks) || !Array.isArray(raw.clips)) throw new Error('This isn’t a ChordKiln project file.');
  if (num(raw.schema, 0, 1e6, 0) > SCHEMA) throw new Error('This project was made with a newer version of ChordKiln.');
  const e = emptyDoc(), str = (x: unknown, f: string) => (typeof x === 'string' && x ? x.slice(0, 80) : f);
  const pc = (x: unknown) => (typeof x === 'string' && /^[A-G](#{0,2}|b{0,2})$/.test(x) ? x : null);
  const tracks = raw.tracks.filter(isObj).map((t, i): Track => {
    const inst = DEFAULTS[t.inst as string] ? (t.inst as string) : 'piano', base = newTrack(inst, 'Track', i), p: any = { ...base.params };
    for (const k of Object.keys(p)) if (isObj(t.params) && typeof t.params[k] === typeof p[k] && (typeof p[k] !== 'number' || isFinite(t.params[k]))) p[k] = t.params[k];
    if (!['sine', 'triangle', 'sawtooth', 'square'].includes(p.wave)) p.wave = base.params.wave;
    return { ...base, id: str(t.id, uid()), name: str(t.name, base.name), kind: t.kind === 'chords' ? 'chords' : inst === 'drums' ? 'drums' : 'notes', color: /^#[0-9a-f]{6}$/i.test(t.color) ? COLORS[OLD.indexOf(t.color)] ?? t.color : base.color, params: p, vol: num(t.vol, -60, 6, 0), pan: num(t.pan, -1, 1, 0), mute: !!t.mute, solo: !!t.solo, ch: Math.round(num(t.ch, 1, 16, base.ch)), ...(['melody', 'bass', 'arp', 'drums'].includes(t.role) ? { role: t.role as Role } : {}), ...(typeof t.style === 'string' ? { style: t.style.slice(0, 30) } : {}),
      notes: (Array.isArray(t.notes) ? t.notes : []).filter(isObj).map((x) => ({ id: uid(), p: Math.round(num(x.p, 0, 127, 60)), t: Math.round(num(x.t, 0, 1e7, 0)), d: Math.round(num(x.d, 1, 1e6, PPQ)), v: num(x.v, 0.01, 1, 0.8) })) };
  });
  const ci = tracks.findIndex((t) => t.kind === 'chords');
  if (ci < 0) tracks.unshift(e.tracks[0]); else tracks.unshift(...tracks.splice(ci, 1));
  tracks.forEach((t, i) => { if (i && t.kind === 'chords') t.kind = 'notes'; });
  const clips = raw.clips.filter(isObj).map((c): Clip => ({ id: uid(), d: Math.round(num(c.d, 30, 1e6, PPQ * 4)), root: pc(c.root), q: quality(c.q).id, bass: pc(c.bass), inv: typeof c.inv === 'number' ? Math.round(num(c.inv, 0, 6, 0)) : null, voicing: ['close', 'open', 'drop2', 'wide', 'jazz'].includes(c.voicing) ? c.voicing : 'close', oct: Math.round(num(c.oct, 1, 7, 4)), v: num(c.v, 0.01, 1, 0.75), custom: Array.isArray(c.custom) && c.custom.length ? c.custom.filter((x: unknown) => typeof x === 'number').map((x: number) => Math.round(num(x, 21, 108, 60))) : null }));
  const lp = isObj(raw.loop) ? raw.loop : e.loop, a = Math.round(num(lp.a, 0, 1e7, 0));
  return { schema: SCHEMA, id: str(raw.id, uid()), name: str(raw.name, 'Untitled'), tonic: Math.round(num(raw.tonic, 0, 11, 0)), scale: scaleIds(raw.scale), ...(isObj(raw.made) && typeof raw.made.style === 'string' ? { made: { style: raw.made.style.slice(0, 30), mood: typeof raw.made.mood === 'string' ? raw.made.mood.slice(0, 30) : null } } : {}), bpm: num(raw.bpm, 30, 300, 100), num: Math.round(num(raw.num, 1, 15, 4)), den: [2, 4, 8, 16].includes(raw.den) ? raw.den : 4, smooth: raw.smooth !== false, bassNote: !!raw.bassNote, loop: { on: !!lp.on, a, b: Math.max(a + 120, Math.round(num(lp.b, 0, 1e7, a + PPQ * 16))) }, clips, tracks };
}
import { scaleDef } from './theory/scales';
const scaleIds = (x: unknown) => scaleDef(String(x)).id;
