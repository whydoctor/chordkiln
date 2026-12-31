import { Clip, Doc, NoteEv, PPQ, chordOf, clampP, clipAt, clipsEnd, insertClips, keyOf, mapTrack, moveNotes, newClip, songEnd, starts, trackNotes, uid, voicings } from './model';
import { toMidi } from './midi';
import { removeProject, saveFile, saveProject } from './storage';
import { GenOptions, fromGenre, generate } from './generate';
import { GENRES, genre } from './genres';
import { MOODS, mood, moodKey } from './moods';
import { engine } from './engine';
import { useS } from './store';
import { Chord, chordName } from './theory/chords';
import { smoothest, voice } from './theory/voicing';

const S = () => useS.getState();
export const chordsTrack = () => S().doc.tracks[0];
export const curTrack = () => S().doc.tracks.find((t) => t.id === S().track) ?? chordsTrack();

export function audition(c: Chord, inv = S().nInv, oct = S().nOct, v = S().nVel) { engine.preview(chordsTrack(), inv === null ? smoothest(c, S().nVoicing, oct, null).notes : voice(c, S().nVoicing, inv, oct), v); }
export function auditionClip(id: string) { const { doc } = S(), i = doc.clips.findIndex((c) => c.id === id); if (i >= 0 && !engine.playing) engine.preview(chordsTrack(), voicings(doc)[i].notes, doc.clips[i].v); }
export const pick = (c: Chord) => { S().set({ picked: c }); audition(c); };

const fresh = (c: Chord | null): Clip => { const s = S(); return newClip(c, s.nLen, { inv: s.nInv, oct: s.nOct, voicing: s.nVoicing, v: s.nVel }); };
export function addChord(c: Chord | null, at?: number, replace = false) {
  const s = S(), n = fresh(c);
  if (at === undefined) { const last = Math.max(-1, ...s.doc.clips.map((x, i) => (s.clips.has(x.id) ? i : -1))); at = last >= 0 ? last + 1 : s.doc.clips.length; }
  const i = at;
  if (replace && s.doc.clips[i]) { const old = s.doc.clips[i]; s.edit((d) => ({ ...d, clips: d.clips.map((x) => (x.id === old.id ? { ...n, id: old.id, d: old.d } : x)) })); s.set({ clips: new Set([old.id]) }); auditionClip(old.id); }
  else { s.edit((d) => insertClips(d, i, [n])); s.set({ clips: new Set([n.id]) }); auditionClip(n.id); }
  s.set({ focus: 'clips', rightTab: 'chord' });
  if (c) s.say(replace ? `Replaced with ${chordName(c)}` : `Added ${chordName(c)}`);
}
export const selectedNotes = (): NoteEv[] => { const t = curTrack(); return trackNotes(S().doc, t).filter((n) => S().notes.has(n.id)); };

/** Chord-track notes belong to their chord, so pitch edits there become that chord's own custom voicing. */
export function editChordNotes(d: Doc, f: (c: Clip, notes: number[]) => number[]): Doc {
  const v = voicings(d);
  return { ...d, clips: d.clips.map((c, i) => { if (!c.root) return c; const next = [...new Set(f(c, v[i].notes))].sort((a, b) => a - b); return next.length === v[i].notes.length && next.every((p, k) => p === v[i].notes[k]) ? c : { ...c, custom: next.length ? next : c.custom }; }) };
}
export function shiftSelected(d: Doc, dt: number, dp: number, ids = S().notes): Doc {
  const t = d.tracks.find((x) => x.id === S().track)!;
  if (t.kind !== 'chords') return mapTrack(d, t.id, (x) => ({ ...x, notes: moveNotes(x.notes, ids, dt, dp) }));
  return editChordNotes(d, (c, n) => n.map((p) => (ids.has(`${c.id}:${p}`) ? clampP(p + dp) : p)));
}
export function nudge(dt: number, dp: number) {
  const s = S(); if (!s.notes.size) return; const ids = s.notes, isChord = curTrack().kind === 'chords';
  s.edit((d) => shiftSelected(d, dt, dp));
  if (isChord) s.set({ notes: new Set([...ids].map((id) => { const [c, p] = id.split(':'); return `${c}:${clampP(+p + dp)}`; })) });
  const l = selectedNotes(); if (dp && !engine.playing && l.length) engine.preview(curTrack(), l.slice(0, 6).map((n) => n.p), l[0].v, 0.3);
}
export function deleteSelection() {
  const s = S();
  if (s.focus === 'roll') { if (!s.notes.size) return; const ids = s.notes, t = curTrack(); s.edit((d) => (t.kind === 'chords' ? editChordNotes(d, (c, n) => { const left = n.filter((p) => !ids.has(`${c.id}:${p}`)); return left.length ? left : n; }) : mapTrack(d, t.id, (x) => ({ ...x, notes: x.notes.filter((n) => !ids.has(n.id)) })))); s.set({ notes: new Set() }); }
  else if (s.clips.size) { const ids = s.clips, i = s.doc.clips.findIndex((c) => ids.has(c.id)); s.edit((d) => ({ ...d, clips: d.clips.filter((c) => !ids.has(c.id)) })); const l = S().doc.clips, n = l[Math.min(i, l.length - 1)]; s.set({ clips: new Set(n ? [n.id] : []) }); }
}
export function copy() {
  const s = S();
  if (s.focus === 'roll') { const l = selectedNotes(); if (l.length) { const t0 = Math.min(...l.map((n) => n.t)); s.set({ noteBoard: l.map((n) => ({ ...n, t: n.t - t0 })) }); s.say(`Copied ${l.length} note${l.length > 1 ? 's' : ''}`); } }
  else { const l = s.doc.clips.filter((c) => s.clips.has(c.id)); if (l.length) { s.set({ clipBoard: l }); s.say(`Copied ${l.length} chord${l.length > 1 ? 's' : ''}`); } }
}
function placeNotes(l: NoteEv[], at: number) {
  const s = S(), t = curTrack(); if (!l.length) return;
  if (t.kind === 'chords') return s.say('Notes can’t be pasted onto the chord track. Select another track first.');
  const add = l.map((n) => ({ ...n, id: uid(), t: n.t + at })); s.edit((d) => mapTrack(d, t.id, (x) => ({ ...x, notes: [...x.notes, ...add] }))); s.set({ notes: new Set(add.map((n) => n.id)) });
}
function placeClips(l: Clip[]) {
  const s = S(); if (!l.length) return; const at = Math.max(-1, ...s.doc.clips.map((c, i) => (s.clips.has(c.id) ? i : -1))) + 1 || s.doc.clips.length;
  const add = l.map((c) => ({ ...c, id: uid() })); s.edit((d) => insertClips(d, at, add)); s.set({ clips: new Set(add.map((c) => c.id)) });
}
export function paste() { const s = S(); if (s.focus === 'roll') { const step = s.snap || 1; placeNotes(s.noteBoard, Math.floor(engine.now() / step) * step); } else placeClips(s.clipBoard); }
export function duplicate() {
  const s = S();
  if (s.focus === 'roll') { const l = selectedNotes(); if (!l.length) return; const a = Math.min(...l.map((n) => n.t)), b = Math.max(...l.map((n) => n.t + n.d)), beat = PPQ, len = Math.max(s.snap || 1, Math.ceil((b - a) / beat) * beat); placeNotes(l.map((n) => ({ ...n, t: n.t - a })), a + len); }
  else placeClips(s.doc.clips.filter((c) => s.clips.has(c.id)));
}
export function selectAll() { const s = S(); if (s.focus === 'roll') s.set({ notes: new Set(trackNotes(s.doc, curTrack()).map((n) => n.id)) }); else s.set({ clips: new Set(s.doc.clips.map((c) => c.id)) }); }
export function loopSelection() {
  const s = S(), st = starts(s.doc.clips); let a = Infinity, b = 0; s.doc.clips.forEach((c, i) => { if (s.clips.has(c.id)) { a = Math.min(a, st[i]); b = Math.max(b, st[i] + c.d); } });
  if (b) { s.edit((d) => ({ ...d, loop: { on: true, a, b } })); engine.seek(a); }
}
export function toggleLoop() { const s = S(); s.edit((d) => ({ ...d, loop: d.loop.on ? { ...d.loop, on: false } : { on: true, a: d.loop.a, b: d.loop.b } })); }
/** Copies the chord voicings to a normal track where each note can be moved and resized freely. */
export function chordsToTrack(make: (notes: NoteEv[], d: Doc) => Doc['tracks'][number]) { const s = S(), notes = trackNotes(s.doc, chordsTrack()).map((n) => ({ ...n, id: uid() })); if (!notes.length) return s.say('Add a chord first.'); const t = make(notes, s.doc); s.edit((d) => ({ ...d, tracks: [...d.tracks, t] })); s.set({ track: t.id, notes: new Set(), focus: 'roll' }); s.say(`Copied chords to “${t.name}”`); }

let roll: { base: Doc; made: Doc } | null = null;
/** A roll starts a fresh idea when it writes new chords from the top. Otherwise "Any" leaves the song's key and tempo alone. */
export const isFresh = (g: GenOptions) => g.chords && !g.append;
/** Tempo the next roll will use, or null when a surprise style will decide. */
export function nextBpm(d: Doc, g: GenOptions): number | null {
  if (g.bpm != null) return g.bpm;
  if (g.style === 'any') return isFresh(g) ? null : d.bpm;
  return isFresh(g) && d.made?.style !== g.style ? genre(g.style)?.bpm ?? d.bpm : d.bpm;
}
const other = <T extends { id: string }>(l: T[], not?: string | null) => { const x = l.filter((y) => y.id !== not); return x[Math.floor(Math.random() * x.length)]; };
/** Rolls a new idea. Rolling again without editing swaps the last idea out; each roll is its own undo step. */
export function randomIdea() {
  const s = S(), o = s.gen, d = s.doc; if (!(o.chords || o.melody || o.bass || o.arp || o.drums)) return s.say('Tick at least one part to generate.');
  const base = roll && roll.made === d ? roll.base : d, fresh = isFresh(o), anyStyle = o.style === 'any' || !genre(o.style), g = anyStyle ? other(GENRES, d.made?.style) : genre(o.style)!;
  const feel = o.mood === 'any' && fresh && !o.key ? other(MOODS, d.made?.mood) : mood(o.mood ?? 'any'), key = o.key ?? (o.mood === 'any' && fresh && feel ? moodKey(feel.id, keyOf(d)) : null) ?? keyOf(d);
  const skip = anyStyle ? (['arp', 'drums'] as const).filter((p) => o[p] && !g[p]) : [];
  const made = generate(base, { ...o, style: g.id, clear: skip, arp: o.arp && !skip.includes('arp'), drums: o.drums && !skip.includes('drums'), bpm: nextBpm(d, o) ?? g.bpm, key }, { inv: s.nInv, oct: s.nOct, voicing: s.nVoicing, v: s.nVel });
  const doc: Doc = { ...made.doc, made: fresh ? { style: g.id, mood: feel?.id ?? null } : { style: g.id, mood: d.made?.mood ?? null } };
  s.edit(() => doc); roll = { base, made: doc }; s.set({ gen: { ...o, bpm: anyStyle ? o.bpm : null, key: null }, clips: new Set(), notes: new Set() });
  if (o.play) { engine.play(made.from); s.set({ playing: true }); } else engine.seek(made.from);
}
let sample: { made: Doc; before: Doc } | null = null;
/** Opens a genre as its own project and plays it. Trying another before editing reuses that project, so samples don't pile up. */
export async function startGenre(id: string, bars: number, bpm?: number) {
  await saveNow(); const s = S(), again = sample && s.doc === sample.made ? sample : null, { doc, opts } = fromGenre(id, bars, Math.random, bpm);
  if (again) doc.id = again.made.id;
  // With no browser storage the current song would be lost, so make this an undoable edit instead.
  if (s.saved === 'off') s.edit(() => doc); else s.load(doc);
  sample = { made: doc, before: again?.before ?? s.doc }; roll = null;
  s.set({ gen: { ...s.gen, ...opts, bpm: null, key: null, mood: 'keep' }, clips: new Set(), notes: new Set(), track: doc.tracks[0].id }); engine.play(0); s.set({ playing: true });
}
/** Changes the song's tempo. On an untouched genre sample it still counts as untouched, so you can keep browsing. */
export function setBpm(n: number) { const s = S(), keep = sample && s.doc === sample.made; s.edit((d) => ({ ...d, bpm: n })); if (keep && sample) sample = { ...sample, made: S().doc }; }
/** Leaves an unedited genre sample and returns to the project that was open before it. */
export async function leaveGenre() { if (!sample || S().doc !== sample.made) return; const { made, before } = sample; sample = null; stop(); S().load(before); await saveNow(); if (made.id !== before.id) await removeProject(made.id).catch(() => {}); }
export const genreFrom = () => (sample && S().doc === sample.made ? sample.before.name : null);
export function togglePlay() {
  const s = S();
  if (engine.playing) { engine.pause(); s.set({ playing: false }); return; }
  if (!songEnd(s.doc)) return s.say('Nothing to play yet. Add a chord or draw a note.');
  engine.play(engine.position); s.set({ playing: true });
}
export function stop() { engine.pause(); engine.position = S().doc.loop.on ? S().doc.loop.a : 0; S().set({ playing: false }); }

let last: Doc | null = null, t = 0;
export async function saveNow(loud = false) {
  clearTimeout(t); t = 0; const d = S().doc;
  try { if (last !== d || loud) await saveProject(d); last = d; if (S().doc === d) S().set({ saved: 'saved' }); if (loud) S().say('Saved in this browser'); }
  catch { S().set({ saved: 'off' }); if (loud) S().say('This browser won’t store projects. Use Export to save a project file.'); }
}
export const markSaved = (d: Doc) => { last = d; };
export function autosave() { if (S().doc === last) return; S().set({ saved: 'saving' }); t ||= window.setTimeout(() => saveNow(), 500); /* a running timer is kept, so steady editing can't postpone the save */ }

export async function exportFile(what: 'project' | 'midi', ids?: string[], label = '') {
  const s = S(), d = s.doc; let msg = '';
  try {
    if (what === 'project') msg = await saveFile(`${d.name}.chordkiln.json`, JSON.stringify(d), 'application/json');
    else { if (!d.tracks.some((x) => (!ids || ids.includes(x.id)) && trackNotes(d, x).length)) return s.say('There are no notes to export yet.'); msg = await saveFile(`${d.name}${label ? ' - ' + label : ''}.mid`, toMidi(d, ids), 'audio/midi'); }
    s.say(msg);
  } catch (e) { s.say(e instanceof Error && e.message ? e.message : 'The file wasn’t saved.'); }
}
export const activeChord = (tick: number) => { const h = clipAt(S().doc.clips, tick); return h ? chordOf(h.clip) : null; };
export const endOfChords = () => clipsEnd(S().doc.clips);
