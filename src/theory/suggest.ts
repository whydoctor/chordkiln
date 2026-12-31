import { Chord, analyze, chordName, chordNotes, diatonic, isDominantType, outsideKey, quality, sameChord, secondaryTarget } from './chords';
import { Key, chroma, mod12, pretty } from './scales';

export interface Suggestion { chord: Chord; score: number; reasons: string[]; inKey: boolean }

/** Scores a move between two chords. Every point comes with a plain-language reason. */
export function scoreMove(a: Chord, b: Chord, key: Key): Suggestion {
  const A = analyze(a, key), B = analyze(b, key), why: [number, string][] = [];
  const step = mod12(chroma(b.root) - chroma(a.root));
  let score = B.inKey ? 1 : 0;
  const add = (n: number, r: string) => { score += n; why.push([n, r]); };
  const pulls = isDominantType(a.q) || A.func === 'Dominant';
  if (step === 5 && pulls) add(5, `Releases the tension in ${chordName(a)}`);
  else if (step === 5) add(2.6, 'Root falls a fifth, a strong natural move');
  if (step === 7) add(1.2, 'Root rises a fifth and opens things up');
  if (A.func === 'Dominant' && A.kind === 'diatonic' && B.kind === 'diatonic' && step === (quality(b.q).ivs.includes('3m') ? 2 : 1)) add(3, 'Sidesteps the expected ending');
  if (A.func === 'Tonic' && B.func === 'Predominant') add(1.6, 'Moves away from home');
  if (A.func === 'Predominant' && B.func === 'Dominant') add(2.4, 'Builds tension toward home');
  if (A.func === 'Dominant' && B.func === 'Tonic' && step !== 5) add(1.2, 'Settles toward home');
  if (A.func === 'Predominant' && B.func === 'Tonic' && step === 7) add(1.4, 'A soft return home');
  const bn = chordNotes(b), common = chordNotes(a).filter((n) => bn.some((m) => chroma(m) === chroma(n)));
  if (common.length && step) add(Math.min(common.length, 3) * 0.7, `Shares ${common.map(pretty).join(', ')}`);
  if (step === 1 || step === 11) add(0.9, 'Root slides by a half step');
  if ([3, 4, 8, 9].includes(step) && !B.inKey && B.kind !== 'secondary') add(1.1, 'A sudden shift in color');
  if (B.kind === 'secondary') { const t = secondaryTarget(b, key); if (t) add(1.3, `Sets up ${chordName(t)}`); }
  if (B.kind === 'borrowed') add(1, B.relation);
  if (step === 0) score -= 4;
  if (!why.length) why.push([0, B.inKey ? 'A bold jump that stays in the key' : 'An unexpected jump']);
  why.sort((x, y) => y[0] - x[0]);
  return { chord: b, score, inKey: B.inKey, reasons: why.slice(0, 2).map((w) => w[1]) };
}
export function suggestNext(from: Chord, key: Key, seventh = quality(from.q).ivs.length > 3): Suggestion[] {
  const want = seventh ? 'seventh' : 'triad';
  const inside = diatonic(key).flatMap((r) => { const c = r.chords.find((x) => quality(x.q).group === want) ?? r.chords.find((x) => quality(x.q).group === 'triad') ?? r.chords[0]; return c ? [c] : []; });
  const outside = outsideKey(key).flatMap((g) => g.chords);
  const rank = (l: Chord[]) => l.filter((c) => !sameChord(c, from)).map((c) => scoreMove(from, c, key)).sort((x, y) => y.score - x.score);
  return [...rank(inside).slice(0, 5), ...rank(outside).slice(0, 4)];
}
