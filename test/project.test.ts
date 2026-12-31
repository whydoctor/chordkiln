import { describe, expect, it } from 'vitest';
import MidiPkg from '@tonejs/midi';
import { NoteEv, PPQ, barTicks, emptyDoc, lockPitch, moveClips, moveNotes, newClip, newTrack, parseDoc, pitchRole, quantize, rekey, setKey, songEnd, splitClip, trackNotes, voicings } from '../src/model';
import { toMidi } from '../src/midi';
import { advance } from '../src/schedule';
import { pushed, redone, undone } from '../src/store';
const { Midi } = MidiPkg as any;
const n = (id: string, p: number, t: number, d = 480, v = 0.8): NoteEv => ({ id, p, t, d, v });
const song = () => { const d = emptyDoc('Test song'); d.bpm = 128; d.num = 3; d.clips = [['C', 'maj'], ['A', 'min'], ['F', 'maj']].map(([root, q]) => newClip({ root, q }, PPQ * 3)); d.tracks[1].notes = [n('a', 72, 0, 160, 0.5), n('b', 74, 160, 160), n('c', 74, 320, 160)]; d.tracks.push(newTrack('drums', 'Drums', 3, [n('k', 36, 0, 120)])); return d; };

describe('MIDI export, read back by an independent parser', () => {
  const d = song(), m = new Midi(toMidi(d));
  it('keeps tempo, meter, resolution and names', () => { expect(m.header.tempos[0].bpm).toBeCloseTo(128, 2); expect(m.header.timeSignatures[0].timeSignature).toEqual([3, 4]); expect(m.header.ppq).toBe(480); expect(m.tracks.map((t: any) => t.name).filter((x: string) => x !== 'Test song')).toEqual(['Chords', 'Lead', 'Drums']); });
  it('keeps pitch, timing, length, velocity', () => { const l = m.tracks.find((t: any) => t.name === 'Lead').notes; expect(l.map((x: any) => [x.midi, x.ticks, x.durationTicks])).toEqual([[72, 0, 160], [74, 160, 160], [74, 320, 160]]); expect(l[0].velocity).toBeCloseTo(0.5, 1); });
  it('puts drums on channel 10 and chords on their own channel', () => { expect(m.tracks.find((t: any) => t.name === 'Drums').channel).toBe(9); expect(m.tracks.find((t: any) => t.name === 'Chords').channel).toBe(0); });
  it('exports one track alone', () => { const one = new Midi(toMidi(d, [d.tracks[0].id])); expect(one.tracks.flatMap((t: any) => t.notes)).toHaveLength(9); });
  it('closes overlapping repeats of the same note', () => { const x = song(); x.tracks[1].notes = [n('a', 60, 0, 960), n('b', 60, 480, 960)]; const l = new Midi(toMidi(x, [x.tracks[1].id])).tracks.flatMap((t: any) => t.notes); expect(l.map((y: any) => [y.ticks, y.durationTicks])).toEqual([[0, 480], [480, 960]]); });
});
describe('playback timing', () => {
  const spt = 60 / 120 / PPQ;
  it('covers every tick once and lands exactly on time', () => { let cur = { tick: 0, time: 10 }, at = 0; for (let t = 10.03; t < 14; t += 0.03) { const r = advance(cur, t, spt, null, 1e6); r.slices.forEach((s) => { expect(s.from).toBeCloseTo(at, 6); expect(s.time).toBeCloseTo(10 + s.from * spt, 9); at = s.to; }); cur = r.cur; } expect(at * spt).toBeGreaterThan(3.9); });
  it('loops without gaps or drift', () => { const r = advance({ tick: 0, time: 0 }, 10, spt, { a: 480, b: 960 }, 1e6); expect(r.slices[0]).toMatchObject({ from: 0, to: 960 }); r.slices.slice(1).forEach((s, i) => { expect(s.from).toBe(480); expect(s.jumped).toBe(true); expect(s.time).toBeCloseTo(1 + i * 0.5, 9); }); });
  it('stops at the end, ignores an empty loop', () => { expect(advance({ tick: 0, time: 0 }, 10, spt, null, 960).ended).toBe(true); expect(advance({ tick: 0, time: 0 }, 1, spt, { a: 5, b: 5 }, 1e6).slices).toHaveLength(1); });
  it('tempo changes the seconds, not the ticks', () => expect(advance({ tick: 0, time: 0 }, 1, 60 / 60 / PPQ, null, 1e6).cur.tick).toBeCloseTo(480));
});
describe('editing', () => {
  it('moves a group and stops at the edge together', () => expect(moveNotes([n('a', 60, 100), n('b', 62, 300)], new Set(['a', 'b']), -200, 1).map((x) => [x.t, x.p])).toEqual([[0, 61], [200, 63]]));
  it('quantizes, including triplets', () => { expect(quantize([n('a', 60, 130, 100)], new Set(), 120)[0]).toMatchObject({ t: 120, d: 120 }); expect(quantize([n('a', 60, 170, 150)], new Set(), 160)[0]).toMatchObject({ t: 160, d: 160 }); });
  it('scale lock picks a neighbour in the scale', () => { expect(lockPitch(61, { tonic: 0, scale: 'major' })).toBe(60); expect(lockPitch(64, { tonic: 0, scale: 'major' })).toBe(64); });
  it('classifies pitches against the chord', () => { const k = { tonic: 0, scale: 'major' }, c = { root: 'G', q: '9' }; expect([67, 71, 69, 72, 66].map((p) => pitchRole(p, c, k))).toEqual(['root', 'chord', 'ext', 'scale', 'out']); });
  it('reorders and splits chords', () => { const d = song(), id = d.clips[2].id; expect(moveClips(d, new Set([id]), 0).clips[0].id).toBe(id); const s = splitClip(d, d.clips[0].id); expect(s.clips).toHaveLength(4); expect(s.clips[0].d + s.clips[1].d).toBe(PPQ * 3); });
  it('changing key moves music the short way and respells', () => { const d = setKey(song(), { tonic: 10, scale: 'major' }, true); expect(d.clips.map((c) => c.root)).toEqual(['Bb', 'G', 'Eb']); expect(d.tracks[1].notes[0].p).toBe(70); expect(d.tracks[3].notes[0].p).toBe(36); });
  it('changing key without moving keeps the notes', () => expect(setKey(song(), { tonic: 5, scale: 'major' }, false).tracks[1].notes[0].p).toBe(72));
  it('changing scale keeps each note on its degree', () => {
    const d = { ...song(), smooth: false }, m = rekey(d, { tonic: 0, scale: 'minor' }); expect(m.clips.map((c) => c.root + c.q)).toEqual(['Cmin', 'Abmaj', 'Fmin']); d.tracks[1].notes = [n('a', 64, 0), n('b', 71, 480)]; expect(rekey(d, { tonic: 0, scale: 'minor' }).tracks[1].notes.map((x) => x.p)).toEqual([63, 70]); expect(m.tracks[3].notes[0].p).toBe(36);
  });
  it('many key changes never flatten a melody or bassline', () => {
    let d = song(); d.tracks[1].notes = [72, 76, 79, 84].map((p, i) => n('a' + i, p, i * 480)); d.tracks[2].notes = [28, 33, 40].map((p, i) => n('b' + i, p, i * 480));
    for (const f of [(x: typeof d, t: number) => setKey(x, { tonic: t, scale: 'major' }, true), (x: typeof d, t: number) => rekey(x, { tonic: t, scale: 'major' })]) for (const seq of [[2, 6, 8, 1], [10, 6, 3, 0]]) { let x = d; for (let i = 0; i < 60; i++) { x = f(x, seq[i % 4]); const a = x.tracks[1].notes.map((y) => y.p), b = x.tracks[2].notes.map((y) => y.p); expect(a.map((p) => p - a[0])).toEqual([0, 4, 7, 12]); expect(b.map((p) => p - b[0])).toEqual([0, 5, 12]); } }
  });
  it('meter sets bar length', () => { expect(barTicks({ num: 6, den: 8 })).toBe(1440); expect(songEnd(song())).toBe(PPQ * 9); });
  it('bass note option adds a low root', () => { const d = { ...song(), bassNote: true }; expect(voicings(d).every((v) => v.notes[0] < 48)).toBe(true); });
});
describe('undo and saving', () => {
  it('undoes and redoes, and a new edit clears redo', () => { const a = emptyDoc('a'), b = { ...a, name: 'b' }, c = { ...a, name: 'c' }; let h = pushed(pushed({ doc: a, past: [], future: [] }, b), c); h = undone(h); expect(h.doc.name).toBe('b'); expect(redone(h).doc.name).toBe('c'); expect(pushed(h, a).future).toHaveLength(0); });
  it('restores a project from its file', () => { const d = song(), back = parseDoc(JSON.parse(JSON.stringify(d))); expect(trackNotes(back, back.tracks[0]).map((x) => [x.p, x.t, x.d])).toEqual(trackNotes(d, d.tracks[0]).map((x) => [x.p, x.t, x.d])); expect(back.tracks[1].params).toEqual(d.tracks[1].params); expect(back.num).toBe(3); });
  it('rejects other files and repairs bad values', () => { expect(() => parseDoc({ hello: 1 })).toThrow(); expect(() => parseDoc({ ...song(), schema: 99 })).toThrow(/newer/); const d = parseDoc({ ...song(), bpm: 'fast', scale: 'nope', clips: [{ root: '<b>', d: -4 }] }); expect(d.bpm).toBe(100); expect(d.scale).toBe('major'); expect(d.clips[0].root).toBeNull(); });
});
