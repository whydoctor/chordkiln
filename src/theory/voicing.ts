import { Chord, quality } from './chords';
import { chroma, mod12, semis } from './scales';

export type Voicing = 'close' | 'open' | 'drop2' | 'wide' | 'jazz';
export const VOICINGS: { id: Voicing; name: string; hint: string }[] = [
  { id: 'close', name: 'Close', hint: 'Notes packed together' },
  { id: 'open', name: 'Open', hint: 'Middle note lifted an octave' },
  { id: 'drop2', name: 'Drop 2', hint: 'Second note from the top dropped an octave' },
  { id: 'wide', name: 'Wide', hint: 'Low root, upper notes spread out' },
  { id: 'jazz', name: 'Jazz', hint: 'Low root, plain fifth left out' },
];
const sort = (a: number[]) => [...new Set(a)].sort((x, y) => x - y);

export function voice(c: Chord, voicing: Voicing, inversion: number, octave: number): number[] {
  const root = 12 * (octave + 1) + chroma(c.root), q = quality(c.q);
  let n = sort(q.ivs.map(semis));
  for (let i = 0; i < inversion % n.length; i++) n = sort([...n.slice(1), n[0] + 12]);
  if (voicing === 'open' && n.length > 2) n = sort([n[0], ...n.slice(2), n[1] + 12]);
  if (voicing === 'drop2') { if (n.length === 3) n = sort([...n, n[0] + 12]); if (n.length > 3) n = sort([...n.slice(0, -2), n[n.length - 2] - 12, n[n.length - 1]]); }
  if (voicing === 'wide' && n.length > 2) n = sort([n[0] - 12, n[2], n[1] + 12, ...n.slice(3).map((x) => (x < 12 ? x + 12 : x))]);
  if (voicing === 'jazz') { if (n.length > 3) n = n.filter((x) => mod12(x) !== 7); n = sort([n[0] - 12, ...n.slice(1)]); }
  let out = n.map((x) => x + root);
  if (c.bass) { let b = out[0] - mod12(out[0] - chroma(c.bass)); out = out.filter((x) => x !== b); if (b === out[0]) b -= 12; out = sort([b, ...out]); }
  return fit(out);
}
const fit = (n: number[]) => { while (n[0] < 21) n = n.map((x) => x + 12); while (n[n.length - 1] > 108) n = n.map((x) => x - 12); return n; };

/** Average distance each note travels, matching nearest neighbours in both directions. */
export function movement(a: number[], b: number[]): number {
  const near = (x: number, l: number[]) => Math.min(...l.map((y) => Math.abs(x - y)));
  return a.reduce((s, x) => s + near(x, b), 0) / a.length + b.reduce((s, x) => s + near(x, a), 0) / b.length;
}
/** Picks the inversion that moves least from the previous chord, with a light pull back to its home register. */
export function smoothest(c: Chord, voicing: Voicing, octave: number, prev: number[] | null): { notes: number[]; inversion: number } {
  if (!prev?.length) return { notes: voice(c, voicing, 0, octave), inversion: 0 };
  const mean = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length, home = 12 * (octave + 1) + 6;
  let best = { notes: [] as number[], inversion: 0 }, cost = Infinity;
  for (let inv = 0; inv < quality(c.q).ivs.length; inv++) for (const o of [-1, 0, 1]) {
    const notes = voice(c, voicing, inv, octave + o);
    const s = movement(prev, notes) + 0.08 * Math.abs(mean(notes) - home);
    if (s < cost - 1e-9) { cost = s; best = { notes, inversion: inv }; }
  }
  return best;
}
