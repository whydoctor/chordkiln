import { describe, expect, it } from 'vitest';
import { analyze, chordName, chordNotes, diatonic, inKey, outsideKey, QUALITIES, quality, roman } from '../src/theory/chords';
import { SCALES, chroma, scaleNotes, semis, spell, tonicName } from '../src/theory/scales';
import { suggestNext } from '../src/theory/suggest';
import { movement, smoothest, voice } from '../src/theory/voicing';
import { Note } from 'tonal';
const C = { tonic: 0, scale: 'major' }, Am = { tonic: 9, scale: 'minor' };
const triads = (k: typeof C) => diatonic(k).map((r) => chordName(r.chords.find((c) => ['maj', 'min', 'dim', 'aug'].includes(c.q))!));

describe('scales and spelling', () => {
  it.each([
    [{ tonic: 7, scale: 'major' }, 'G A B C D E F#'], [{ tonic: 5, scale: 'major' }, 'F G A Bb C D E'], [{ tonic: 1, scale: 'major' }, 'Db Eb F Gb Ab Bb C'],
    [{ tonic: 1, scale: 'minor' }, 'C# D# E F# G# A B'], [{ tonic: 6, scale: 'major' }, 'F# G# A# B C# D# E#'], [{ tonic: 9, scale: 'harmonic-minor' }, 'A B C D E F G#'],
    [{ tonic: 2, scale: 'dorian' }, 'D E F G A B C'], [{ tonic: 0, scale: 'lydian' }, 'C D E F# G A B'], [{ tonic: 9, scale: 'minor-pentatonic' }, 'A C D E G'], [{ tonic: 4, scale: 'phrygian-dominant' }, 'E F G# A B C D'],
  ])('%o', (k, notes) => expect(scaleNotes(k).join(' ')).toBe(notes));
  it('uses each letter once in every seven-note scale, in all 12 keys', () => {
    for (const s of SCALES.filter((x) => x.ivs.length === 7)) for (let t = 0; t < 12; t++) expect(new Set(scaleNotes({ tonic: t, scale: s.id }).map((n) => n[0])).size).toBe(7);
  });
  it('interval sizes agree with tonal', () => { for (const q of QUALITIES) for (const iv of q.ivs) expect(semis(iv)).toBe(Note.midi(Note.transpose('C2', iv))! - 36); });
  it('spells outside notes by context', () => { expect(spell(10, C)).toBe('Bb'); expect(spell(6, C)).toBe('F#'); expect(tonicName({ tonic: 3, scale: 'minor' })).toBe('Eb'); });
});
describe('chords', () => {
  it.each([['C', 'maj7', 'C E G B'], ['F#', 'dim7', 'F# A C Eb'], ['Eb', 'm7', 'Eb Gb Bb Db'], ['G', '7b9', 'G B D F Ab'], ['Ab', 'min', 'Ab Cb Eb'], ['E', '7#9', 'E G# B D F##'], ['D', '13', 'D F# A C E B']])('%s %s', (root, q, n) => expect(chordNotes({ root, q }).join(' ')).toBe(n));
  it('slash and flat names', () => { expect(chordName({ root: 'C', q: 'maj', bass: 'E' })).toBe('C/E'); expect(chordName({ root: 'Bb', q: 'm7b5' })).toBe('B♭m7♭5'); });
  it('harmonizes keys', () => {
    expect(triads(C)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(triads(Am)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
    expect(triads({ tonic: 0, scale: 'harmonic-minor' })).toEqual(['Cm', 'Ddim', 'E♭aug', 'Fm', 'G', 'A♭', 'Bdim']);
  });
  it('checks sevenths against the key', () => { expect(inKey({ root: 'G', q: '7' }, C)).toBe(true); expect(inKey({ root: 'C', q: '7' }, C)).toBe(false); });
});
describe('analysis', () => {
  it.each([['G', '7', 'V7'], ['B', 'm7b5', 'viiø7'], ['D', '7', 'V7/V'], ['E', '7', 'V7/vi'], ['C', '7', 'V7/IV'], ['F', 'min', 'iv'], ['Bb', 'maj', '♭VII'], ['Ab', 'maj', '♭VI'], ['Db', 'maj', '♭II']])('%s%s in C is %s', (root, q, r) => expect(analyze({ root, q }, C).roman).toBe(r));
  it('names where borrowed chords come from', () => { expect(analyze({ root: 'F', q: 'min' }, C).relation).toBe('Borrowed from C minor'.replace('minor', 'natural minor')); });
  it('minor key numerals', () => { expect(['Am', 'F', 'G'].map((_, i) => roman([{ root: 'A', q: 'min' }, { root: 'F', q: 'maj' }, { root: 'G', q: 'maj' }][i], Am))).toEqual(['i', 'VI', 'VII']); });
  it('figured inversions', () => { expect(roman({ root: 'C', q: 'maj' }, C, 1)).toBe('I⁶'); expect(roman({ root: 'G', q: '7' }, C, 1)).toBe('V⁶₅'); expect(roman({ root: 'F', q: 'maj7' }, C, 1)).toBe('IV⁶₅'); });
  it('functions', () => expect(['C', 'F', 'G'].map((r) => analyze({ root: r, q: 'maj' }, C).func)).toEqual(['Tonic', 'Predominant', 'Dominant']));
  it('every scale and key produces usable palettes', () => { for (const s of SCALES) for (let t = 0; t < 12; t++) { const k = { tonic: t, scale: s.id }; expect(diatonic(k).some((r) => r.chords.length)).toBe(true); outsideKey(k).forEach((g) => g.chords.forEach((c) => { expect(analyze(c, k).roman).toBeTruthy(); expect(inKey(c, k)).toBe(false); })); } });
});
describe('suggestions', () => {
  it('G7 leads home first', () => { const s = suggestNext({ root: 'G', q: '7' }, C); expect(chroma(s[0].chord.root)).toBe(0); expect(s[0].reasons[0]).toContain('Releases'); });
  it('Dm7 leads to G7', () => expect(chordName(suggestNext({ root: 'D', q: 'm7' }, C)[0].chord)).toBe('G7'));
  it('always offers in-key and outside options with reasons', () => { const s = suggestNext({ root: 'A', q: 'min' }, C); expect(s.some((x) => x.inKey) && s.some((x) => !x.inKey)).toBe(true); s.forEach((x) => expect(x.reasons.length).toBeGreaterThan(0)); });
});
describe('voicing', () => {
  const c = { root: 'C', q: 'maj' };
  it('inversions', () => { expect(voice(c, 'close', 0, 4)).toEqual([60, 64, 67]); expect(voice(c, 'close', 1, 4)).toEqual([64, 67, 72]); expect(voice(c, 'close', 2, 4)).toEqual([67, 72, 76]); });
  it('styles', () => { expect(voice(c, 'open', 0, 4)).toEqual([60, 67, 76]); expect(voice({ root: 'C', q: 'maj7' }, 'drop2', 0, 4)).toEqual([55, 60, 64, 71]); expect(voice({ root: 'C', q: 'maj7' }, 'jazz', 0, 4)).toEqual([48, 64, 71]); });
  it('slash bass is lowest', () => expect(voice({ ...c, bass: 'E' }, 'close', 0, 4)[0] % 12).toBe(4));
  it('smooth leading never moves more than root position and keeps every chord tone', () => {
    const prog = [['C', 'maj'], ['A', 'min'], ['F', 'maj'], ['G', '7']].map(([root, q]) => ({ root, q })); let prev = voice(prog[0], 'close', 0, 4);
    for (const x of prog.slice(1)) { const s = smoothest(x, 'close', 4, prev); expect(movement(prev, s.notes)).toBeLessThanOrEqual(movement(prev, voice(x, 'close', 0, 4))); expect(new Set(s.notes.map((n) => n % 12)).size).toBe(quality(x.q).ivs.length); prev = s.notes; }
  });
  it('C to Am keeps C and E in place', () => expect(smoothest({ root: 'A', q: 'min' }, 'close', 4, [60, 64, 67]).notes).toEqual([60, 64, 69]));
});
