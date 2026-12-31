import { Note } from 'tonal';

/** Scales are interval formulas; every note name is derived from them. */
export interface ScaleDef { id: string; name: string; ivs: string[]; family: 'major' | 'minor' | 'mode' | 'other' }
const s = (id: string, name: string, family: ScaleDef['family'], ivs: string): ScaleDef => ({ id, name, family, ivs: ivs.split(' ') });

export const SCALES: ScaleDef[] = [
  s('major', 'Major (Ionian)', 'major', '1P 2M 3M 4P 5P 6M 7M'),
  s('minor', 'Natural minor (Aeolian)', 'minor', '1P 2M 3m 4P 5P 6m 7m'),
  s('harmonic-minor', 'Harmonic minor', 'minor', '1P 2M 3m 4P 5P 6m 7M'),
  s('melodic-minor', 'Melodic minor', 'minor', '1P 2M 3m 4P 5P 6M 7M'),
  s('dorian', 'Dorian', 'mode', '1P 2M 3m 4P 5P 6M 7m'),
  s('phrygian', 'Phrygian', 'mode', '1P 2m 3m 4P 5P 6m 7m'),
  s('lydian', 'Lydian', 'mode', '1P 2M 3M 4A 5P 6M 7M'),
  s('mixolydian', 'Mixolydian', 'mode', '1P 2M 3M 4P 5P 6M 7m'),
  s('locrian', 'Locrian', 'mode', '1P 2m 3m 4P 5d 6m 7m'),
  s('major-pentatonic', 'Major pentatonic', 'other', '1P 2M 3M 5P 6M'),
  s('minor-pentatonic', 'Minor pentatonic', 'other', '1P 3m 4P 5P 7m'),
  s('blues', 'Blues', 'other', '1P 3m 4P 5d 5P 7m'),
  s('whole-tone', 'Whole tone', 'other', '1P 2M 3M 4A 5A 7m'),
  s('diminished', 'Diminished (whole-half)', 'other', '1P 2M 3m 4P 5d 6m 6M 7M'),
  s('phrygian-dominant', 'Phrygian dominant', 'mode', '1P 2m 3M 4P 5P 6m 7m'),
  s('double-harmonic', 'Double harmonic major', 'mode', '1P 2m 3M 4P 5P 6m 7M'),
  s('harmonic-major', 'Harmonic major', 'mode', '1P 2M 3M 4P 5P 6m 7M'),
  s('hungarian-minor', 'Hungarian minor', 'mode', '1P 2M 3m 4A 5P 6m 7M'),
  s('lydian-dominant', 'Lydian dominant', 'mode', '1P 2M 3M 4A 5P 6M 7m'),
];

export interface Key { tonic: number; scale: string }
export const keyId = (k: Key) => k.tonic + k.scale;
export const chroma = memo((n: string) => n, (n) => Note.chroma(n) as number);
export const accidentals = (n: string) => n.slice(1).split('').reduce((a, c) => a + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
export const scaleDef = (id: string) => SCALES.find((x) => x.id === id) ?? SCALES[0];
export const mod12 = (n: number) => ((n % 12) + 12) % 12;

// Order breaks ties: F# before Gb, Eb before D#.
const TONICS = ['C', 'F', 'G', 'D', 'A', 'E', 'B', 'Bb', 'Eb', 'Ab', 'Db', 'F#', 'C#', 'Gb', 'G#', 'D#', 'A#', 'Cb', 'E#', 'B#', 'Fb'];

/** The spelling of a tonic that needs the fewest accidentals across the scale. */
export const tonicName = memo(keyId, (key: Key): string => {
  const ivs = scaleDef(key.scale).ivs;
  let best = 'C', cost = Infinity;
  for (const t of TONICS) {
    if (chroma(t) !== mod12(key.tonic)) continue;
    const c = ivs.reduce((a, iv) => { const n = Math.abs(accidentals(Note.transpose(t, iv))); return a + n * n; }, 0);
    if (c < cost) { cost = c; best = t; }
  }
  return best;
});

export const scaleNotes = memo(keyId, (key: Key): string[] => { const t = tonicName(key); return scaleDef(key.scale).ivs.map((iv) => Note.transpose(t, iv)); });
export const scaleChromas = memo(keyId, (key: Key) => new Set(scaleNotes(key).map(chroma)));

/** "3m" -> "♭3", "4A" -> "♯4" */
export function ivLabel(iv: string): string {
  const num = parseInt(iv, 10), q = iv.replace(/[\d-]/g, '');
  const perfect = [1, 4, 5].includes(((num - 1) % 7) + 1);
  const flats = q[0] === 'm' ? 1 : q[0] === 'd' ? q.length + (perfect ? 0 : 1) : 0;
  return '♭'.repeat(flats) + (q[0] === 'A' ? '♯'.repeat(q.length) : '') + num;
}
/** Theory results depend only on their inputs, so each is worked out once. Treat results as read-only. */
export function memo<A extends unknown[], R>(id: (...a: A) => string, f: (...a: A) => R): (...a: A) => R {
  const m = new Map<string, R>();
  return (...a) => { const k = id(...a); let v = m.get(k); if (v === undefined) { if (m.size > 5000) m.clear(); m.set(k, (v = f(...a))); } return v; };
}
export const pretty = (n: string) => n.replace(/#/g, '♯').replace(/b/g, '♭');

const CHROMATIC = ['1P', '2m', '2M', '3m', '3M', '4P', '4A', '5P', '6m', '6M', '7m', '7M'];
/** Names any pitch class in the context of a key: scale spelling first, then a conventional chromatic one. */
export function spell(c: number, key: Key): string {
  const hit = scaleNotes(key).find((n) => chroma(n) === mod12(c));
  if (hit) return hit;
  const t = tonicName(key);
  const n = Note.transpose(t, CHROMATIC[mod12(c - chroma(t))]);
  return Math.abs(accidentals(n)) > 1 ? Note.simplify(n) : n;
}
/** Scale degree label for a pitch, e.g. 1, ♭3, ♯4. */
export function degreeLabel(c: number, key: Key): string {
  const d = mod12(c - key.tonic);
  const iv = scaleDef(key.scale).ivs.find((i) => mod12(semis(i)) === d) ?? CHROMATIC[d];
  return ivLabel(iv);
}
const BASE = [0, 2, 4, 5, 7, 9, 11];
export function semis(iv: string): number {
  const num = parseInt(iv, 10), q = iv.replace(/[\d-]/g, ''), i = (num - 1) % 7;
  const perfect = i === 0 || i === 3 || i === 4;
  const adj = q[0] === 'A' ? q.length : q[0] === 'm' ? -1 : q[0] === 'd' ? -(q.length + (perfect ? 0 : 1)) : 0;
  return BASE[i] + 12 * Math.floor((num - 1) / 7) + adj;
}
