import { describe, expect, it } from 'vitest';
import { MOODS, moodKey } from '../src/moods';
import { GENRES } from '../src/genres';
import { GenOptions, fromGenre, generate } from '../src/generate';
import { PPQ, barTicks, clipsEnd, parseDoc, trackNotes, emptyDoc, keyOf, newClip, chordOf, songEnd } from '../src/model';
import { inKey } from '../src/theory/chords';
import { SCALES, mod12, scaleChromas } from '../src/theory/scales';
const rng = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const all: GenOptions = { bars: 4, chords: true, melody: true, bass: true, arp: true, drums: true, style: 'any', append: false, play: false };
describe('random ideas', () => {
  it('stay in key and fill exactly the chosen bars, in every scale, meter and length', () => {
    let s = 1;
    for (const sc of SCALES) for (const [num, den] of [[4, 4], [3, 4], [6, 8], [7, 8], [5, 4]]) for (const bars of [1, 2, 3, 8, 13]) {
      const d = { ...emptyDoc(), scale: sc.id, tonic: s % 12, num, den }, g = generate(d, { ...all, bars }, {}, rng(s++)).doc, len = bars * barTicks(d), cs = scaleChromas(keyOf(d));
      expect(clipsEnd(g.clips)).toBe(len); g.clips.forEach((c) => expect(inKey(chordOf(c)!, keyOf(d))).toBe(true));
      for (const t of g.tracks.slice(1)) { expect(t.notes.length).toBeGreaterThan(0); for (const n of t.notes) { expect(n.t >= 0 && n.t + n.d <= len && n.d > 0 && Number.isInteger(n.t)).toBe(true); if (t.kind !== 'drums') expect(cs.has(mod12(n.p)), `${sc.id} ${t.name} ${n.p}`).toBe(true); } }
    }
  });
  it('leave unticked parts alone', () => { const d = generate(emptyDoc(), all, {}, rng(5)).doc, g = generate(d, { ...all, chords: false, drums: false, bass: false }, {}, rng(9)).doc; expect(g.clips).toBe(d.clips); expect(g.tracks[2].notes).toBe(d.tracks[2].notes); expect(g.tracks[1].notes).not.toEqual(d.tracks[1].notes); });
  it('add to the end after what is there', () => { const d = { ...emptyDoc(), clips: [newClip({ root: 'C', q: 'maj' }, PPQ * 3)] }, r = generate(d, { ...all, append: true, bars: 2 }, {}, rng(3)); expect(r.from).toBe(PPQ * 4); expect(r.doc.clips[0]).toBe(d.clips[0]); expect(songEnd(r.doc)).toBe(PPQ * 12); });
  it('vary from roll to roll', () => { const l = new Set(Array.from({ length: 20 }, (_, i) => generate(emptyDoc(), all, {}, rng(i + 1)).doc.clips.map((c) => c.root + c.q).join())); expect(l.size).toBeGreaterThan(15); });
});

describe('moods', () => {
  it('pick a fitting, different key, and everything kept or made lands in it', () => {
    let s = 1; const start = generate(emptyDoc(), all, {}, rng(4)).doc;
    for (const m of MOODS) for (let i = 0; i < 25; i++) for (const append of [true, false]) {
      const key = moodKey(m.id, keyOf(start), rng(s++))!; expect(m.scales).toContain(key.scale); expect(key).not.toEqual(keyOf(start));
      const g = generate(start, { ...all, append, chords: append, melody: false, key }, {}, rng(s++)).doc, cs = scaleChromas(key); expect(keyOf(g)).toEqual(key);
      expect(g.clips.every((c) => !c.root || inKey(chordOf(c)!, key)), m.id).toBe(true); g.tracks.filter((t) => t.kind !== 'drums').forEach((t) => trackNotes(g, t).forEach((x) => expect(cs.has(mod12(x.p)), m.id + t.name).toBe(true)));
    }
  });
});
describe('genres', () => {
  it('start inside their usual tempo range', () => GENRES.forEach((g) => expect(g.bpm >= g.range[0] && g.bpm <= g.range[1], g.id).toBe(true)));
  it('a roll can set the tempo or leave it alone', () => { const d = { ...emptyDoc(), bpm: 80 }; expect(generate(d, { ...all, style: 'dnb', bpm: 174 }, {}, rng(2)).doc.bpm).toBe(174); expect(generate(d, { ...all, style: 'dnb', bpm: null }, {}, rng(2)).doc.bpm).toBe(80); expect(fromGenre('dnb', 4, rng(2), 165).doc.bpm).toBe(165); });
  it('patterns are one bar of known symbols', () => { for (const g of GENRES) { [...g.bass.pat.filter((x) => x !== 'walk'), ...(g.arp?.pat ?? []), ...(g.drums?.pat.flatMap((x) => Object.values(x)) ?? [])].forEach((x) => expect(x, g.id).toHaveLength(16)); [...g.minor, ...g.major].forEach((x) => expect(x).toMatch(/^[1-7]( [1-7])*$/)); } });
  it('every genre makes a full, in-key project at every length, and survives saving', () => {
    for (const g of GENRES) for (let s = 1; s <= 12; s++) for (const bars of [1, 3, 8]) {
      const { doc: d } = fromGenre(g.id, bars, rng(s * 97 + bars)), len = bars * barTicks(d), cs = scaleChromas(keyOf(d));
      expect(d.bpm).toBe(g.bpm); expect(clipsEnd(d.clips)).toBe(len); expect(d.clips.every((c) => inKey(chordOf(c)!, keyOf(d)))).toBe(true);
      expect(d.tracks).toHaveLength(3 + (g.arp ? 1 : 0) + (g.drums ? 1 : 0)); expect(new Set(d.tracks.map((t) => t.ch)).size).toBe(d.tracks.length);
      for (const t of d.tracks) { const l = trackNotes(d, t); expect(l.length, g.id + ' ' + t.name).toBeGreaterThan(0); for (const n of l) { expect(n.t >= 0 && n.t + n.d <= len && n.d > 0 && n.p >= 21 && n.p <= 108 && Number.isInteger(n.t + n.d), `${g.id} ${t.name} ${JSON.stringify(n)} ${len}`).toBe(true); if (t.kind !== 'drums') expect(cs.has(mod12(n.p)), `${g.id} ${t.name}`).toBe(true); } }
      expect(parseDoc(JSON.parse(JSON.stringify(d))).tracks.map((t) => t.role)).toEqual(d.tracks.map((t) => t.role));
    }
  });
  it('styles also work in any scale and meter, reusing the same tracks', () => { let s = 1; for (const g of GENRES) for (const sc of SCALES) { const d = { ...emptyDoc(), scale: sc.id, tonic: s % 12, num: [4, 3, 6, 7][s % 4], den: [4, 4, 8, 8][s % 4] }, a = generate(d, { ...all, style: g.id }, {}, rng(s++)).doc, b = generate(a, { ...all, style: g.id }, {}, rng(s++)).doc, cs = scaleChromas(keyOf(d)); expect(b.tracks.length).toBe(a.tracks.length); b.tracks.filter((t) => t.kind !== 'drums').forEach((t) => trackNotes(b, t).forEach((n) => expect(cs.has(mod12(n.p)), `${g.id} ${sc.id} ${t.name}`).toBe(true))); } });
});
