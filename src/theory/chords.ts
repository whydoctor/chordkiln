import { Note } from 'tonal';
import { Key, accidentals, chroma, keyId, memo, mod12, pretty, scaleChromas, scaleDef, scaleNotes, semis, spell, tonicName } from './scales';

export type Tone = 'major' | 'minor' | 'dim' | 'aug' | 'sus' | 'power';
export type Group = 'triad' | 'seventh' | 'ninth' | 'sus' | 'added' | 'extended' | 'altered';
export interface Quality { id: string; sym: string; name: string; tone: Tone; group: Group; ivs: string[]; about: string }
const q = (id: string, sym: string, name: string, tone: Tone, group: Group, ivs: string, about: string): Quality => ({ id, sym, name, tone, group, ivs: ivs.split(' '), about });

export const QUALITIES: Quality[] = [
  q('maj', '', 'major', 'major', 'triad', '1P 3M 5P', 'Stable and bright. The major third gives it its open sound.'),
  q('min', 'm', 'minor', 'minor', 'triad', '1P 3m 5P', 'Stable but darker. The lowered third is the only change from major.'),
  q('dim', 'dim', 'diminished', 'dim', 'triad', '1P 3m 5d', 'Tense and unstable. The lowered fifth wants to move, often up a half step.'),
  q('aug', 'aug', 'augmented', 'aug', 'triad', '1P 3M 5A', 'Floating and unresolved. The raised fifth tends to climb another half step.'),
  q('5', '5', 'power chord', 'power', 'triad', '1P 5P', 'No third, so neither major nor minor. Holds up well under distortion.'),
  q('sus2', 'sus2', 'suspended second', 'sus', 'sus', '1P 2M 5P', 'The second replaces the third, leaving it open and airy.'),
  q('sus4', 'sus4', 'suspended fourth', 'sus', 'sus', '1P 4P 5P', 'The fourth replaces the third and leans down toward it.'),
  q('7sus4', '7sus4', 'dominant seventh suspended', 'sus', 'sus', '1P 4P 5P 7m', 'A softer dominant. It pulls home without the bite of the third.'),
  q('9sus4', '9sus4', 'dominant ninth suspended', 'sus', 'sus', '1P 4P 5P 7m 9M', 'Wide and smooth. Common in house and soul.'),
  q('maj7', 'maj7', 'major seventh', 'major', 'seventh', '1P 3M 5P 7M', 'Warm and relaxed. The seventh sits a half step under the root.'),
  q('7', '7', 'dominant seventh', 'major', 'seventh', '1P 3M 5P 7m', 'The third and seventh form a tritone that wants to close in on the chord a fifth below.'),
  q('m7', 'm7', 'minor seventh', 'minor', 'seventh', '1P 3m 5P 7m', 'Mellow and easy to move from. A staple of soul, house, and lo-fi.'),
  q('m7b5', 'm7b5', 'half-diminished', 'dim', 'seventh', '1P 3m 5d 7m', 'A dark setup chord. It usually leads to a dominant.'),
  q('dim7', 'dim7', 'diminished seventh', 'dim', 'seventh', '1P 3m 5d 7d', 'Built entirely from minor thirds, so it can resolve in several directions.'),
  q('mMaj7', 'm(maj7)', 'minor major seventh', 'minor', 'seventh', '1P 3m 5P 7M', 'Minor with a sharp edge. Often used for suspense.'),
  q('maj7#5', 'maj7#5', 'augmented major seventh', 'aug', 'seventh', '1P 3M 5A 7M', 'Bright and strange. It rarely sits still.'),
  q('maj9', 'maj9', 'major ninth', 'major', 'ninth', '1P 3M 5P 7M 9M', 'A major seventh with extra air on top.'),
  q('9', '9', 'dominant ninth', 'major', 'ninth', '1P 3M 5P 7m 9M', 'A fuller dominant that still pulls toward a chord a fifth below.'),
  q('m9', 'm9', 'minor ninth', 'minor', 'ninth', '1P 3m 5P 7m 9M', 'Deep and smooth. The ninth softens the minor sound.'),
  q('6', '6', 'major sixth', 'major', 'added', '1P 3M 5P 6M', 'Settled and a little nostalgic. A gentler ending than a major seventh.'),
  q('m6', 'm6', 'minor sixth', 'minor', 'added', '1P 3m 5P 6M', 'Minor with a bittersweet lift.'),
  q('add9', 'add9', 'added ninth', 'major', 'added', '1P 3M 5P 9M', 'A major triad with sparkle, and no seventh to add tension.'),
  q('madd9', 'm(add9)', 'minor added ninth', 'minor', 'added', '1P 3m 5P 9M', 'Aching and cinematic. The ninth rubs against the minor third.'),
  q('6/9', '6/9', 'six-nine', 'major', 'added', '1P 3M 5P 6M 9M', 'Open and resolved, with a pentatonic color.'),
  q('11', '11', 'dominant eleventh', 'major', 'extended', '1P 3M 5P 7m 9M 11P', 'Dense. The third and eleventh clash, so players often leave the third out.'),
  q('m11', 'm11', 'minor eleventh', 'minor', 'extended', '1P 3m 5P 7m 9M 11P', 'Spacious stacked color without a harsh clash.'),
  q('maj7#11', 'maj7#11', 'major seventh sharp eleven', 'major', 'extended', '1P 3M 5P 7M 11A', 'The Lydian sound: bright and dreamlike.'),
  q('maj13', 'maj13', 'major thirteenth', 'major', 'extended', '1P 3M 5P 7M 9M 13M', 'Lush. Nearly the whole scale at once.'),
  q('13', '13', 'dominant thirteenth', 'major', 'extended', '1P 3M 5P 7m 9M 13M', 'A rich dominant with a jazz and funk flavor.'),
  q('m13', 'm13', 'minor thirteenth', 'minor', 'extended', '1P 3m 5P 7m 9M 13M', 'Minor with a Dorian glow.'),
  q('7b5', '7b5', 'dominant seventh flat five', 'aug', 'altered', '1P 3M 5d 7m', 'Contains two tritones, so it can also slide down a half step.'),
  q('7#5', '7#5', 'dominant seventh sharp five', 'aug', 'altered', '1P 3M 5A 7m', 'A dominant with extra upward push.'),
  q('7b9', '7b9', 'dominant seventh flat nine', 'major', 'altered', '1P 3M 5P 7m 9m', 'A darker dominant that resolves strongly to minor.'),
  q('7#9', '7#9', 'dominant seventh sharp nine', 'major', 'altered', '1P 3M 5P 7m 9A', 'Major and minor third together: gritty and bluesy.'),
  q('7#11', '7#11', 'dominant seventh sharp eleven', 'major', 'altered', '1P 3M 5P 7m 11A', 'A bright dominant that often resolves down a half step.'),
  q('7b13', '7b13', 'dominant seventh flat thirteen', 'major', 'altered', '1P 3M 5P 7m 13m', 'A dominant borrowed from minor.'),
];
const byId = new Map(QUALITIES.map((x) => [x.id, x]));
export const quality = (id: string) => byId.get(id) ?? QUALITIES[0];

export interface Chord { root: string; q: string; bass?: string | null }
export const chordNotes = memo((c: Chord) => c.root + ' ' + c.q, (c) => quality(c.q).ivs.map((iv) => Note.transpose(c.root, iv)));
export const chordName = (c: Chord) => pretty(c.root) + quality(c.q).sym.replace(/b(?=\d)/g, '♭').replace(/#/g, '♯') + (c.bass && chroma(c.bass) !== chroma(c.root) ? '/' + pretty(c.bass) : '');
export const sameChord = (a: Chord, b: Chord) => chroma(a.root) === chroma(b.root) && a.q === b.q;

/** Seven-note scales compare spelled names, so A♭ C♭ E♭ is not mistaken for A♭ B E♭. */
export function inKey(c: Chord, key: Key): boolean {
  if (scaleDef(key.scale).ivs.length === 7) { const set = new Set(scaleNotes(key)); if (!chordNotes(c).every((n) => set.has(n))) return false; }
  const cs = scaleChromas(key);
  return chordNotes(c).every((n) => cs.has(chroma(n))) && (!c.bass || cs.has(chroma(c.bass)));
}

export interface DegreeRow { degree: number; root: string; roman: string; chords: Chord[] }
/** Every chord formula that fits the scale, tested on every scale degree. */
export const diatonic = memo(keyId, (key: Key): DegreeRow[] =>
  scaleNotes(key).map((root, i) => {
    const chords = QUALITIES.map((x) => ({ root, q: x.id })).filter((c) => inKey(c, key));
    const lead = chords.find((c) => ['maj', 'min', 'dim', 'aug'].includes(c.q)) ?? chords[0];
    return { degree: i + 1, root, roman: lead ? roman(lead, key) : String(i + 1), chords };
  }));
const triadOn = (row: DegreeRow) => row.chords.find((c) => ['maj', 'min', 'dim', 'aug'].includes(c.q));

const NUM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
function referenceScale(key: Key): string[] {
  const def = scaleDef(key.scale);
  if (def.ivs.length === 7) return scaleNotes(key);
  const t = tonicName(key);
  return scaleDef(def.ivs.includes('3M') ? 'major' : 'minor').ivs.map((iv) => Note.transpose(t, iv));
}
export function degreeOf(root: string, key: Key): { deg: number; acc: number } {
  const ref = referenceScale(key);
  const deg = ref.findIndex((n) => n[0] === root[0]);
  return { deg, acc: accidentals(root) - accidentals(ref[deg]) };
}
export function roman(c: Chord, key: Key, inversion = 0): string {
  const { deg, acc } = degreeOf(c.root, key), ql = quality(c.q);
  const lower = ql.ivs.includes('3m');
  let suffix = ql.sym;
  if (c.q === 'dim') suffix = '°'; else if (c.q === 'aug') suffix = '+';
  else if (c.q === 'dim7') suffix = '°7'; else if (c.q === 'm7b5') suffix = 'ø7';
  else if (lower) suffix = suffix.replace(/^m/, '');
  if (c.q === '6' || c.q === 'm6') suffix = 'add6'; // a bare 6 would read as first inversion
  const seventh = ql.group === 'seventh';
  if (inversion > 0 && ql.ivs.length <= 4 && (seventh || ['maj', 'min', 'dim', 'aug'].includes(c.q))) {
    const fig = seventh ? ['', '⁶₅', '⁴₃', '⁴₂'][inversion] : ['', '⁶', '⁶₄'][inversion];
    suffix = suffix.replace(/^maj7$/, '').replace(/7$/, '') + (fig ?? '');
  }
  return (acc < 0 ? '♭'.repeat(-acc) : '♯'.repeat(acc)) + (lower ? NUM[deg].toLowerCase() : NUM[deg]) + suffix.replace(/b(?=\d)/g, '♭').replace(/#/g, '♯');
}

export const isDominantType = (id: string) => { const i = quality(id).ivs; return i.includes('3M') && i.includes('7m'); };
/** The in-key major or minor chord that c would act as a dominant of, if c is a secondary dominant. */
export function secondaryTarget(c: Chord, key: Key): Chord | null {
  if (inKey(c, key) || !(c.q === 'maj' || isDominantType(c.q))) return null;
  const t = mod12(chroma(c.root) + 5);
  if (t === mod12(key.tonic)) return null;
  const row = diatonic(key).find((r) => chroma(r.root) === t), triad = row && triadOn(row);
  return triad && (triad.q === 'maj' || triad.q === 'min') ? triad : null;
}

export type Func = 'Tonic' | 'Predominant' | 'Dominant';
export interface Analysis { roman: string; func: Func | null; inKey: boolean; relation: string; kind: 'diatonic' | 'secondary' | 'borrowed' | 'chromatic' }
const FUNC: Func[] = ['Tonic', 'Predominant', 'Tonic', 'Predominant', 'Dominant', 'Tonic', 'Dominant'];
const PARALLEL: Record<string, string[]> = { major: ['minor', 'mixolydian', 'dorian', 'lydian', 'phrygian'], minor: ['harmonic-minor', 'melodic-minor', 'dorian', 'major', 'phrygian'] };

export function borrowedFrom(c: Chord, key: Key): string | null {
  const def = scaleDef(key.scale), side = def.ivs.includes('3M') ? 'major' : 'minor';
  for (const id of [side, ...PARALLEL[side]]) {
    if (id !== key.scale && inKey({ root: spell(chroma(c.root), { tonic: key.tonic, scale: id }), q: c.q }, { tonic: key.tonic, scale: id })) return id;
  }
  return null;
}
export function analyze(c: Chord, key: Key, inversion = 0): Analysis {
  const def = scaleDef(key.scale), tonal = def.family === 'major' || def.family === 'minor';
  const { deg, acc } = degreeOf(c.root, key);
  const plain = roman(c, key, inversion);
  if (inKey(c, key)) return { roman: plain, func: tonal ? FUNC[deg] : null, inKey: true, kind: 'diatonic', relation: 'In key' };
  const target = secondaryTarget(c, key);
  if (target) return { roman: 'V' + quality(c.q).sym.replace(/b(?=\d)/g, '♭').replace(/#/g, '♯') + '/' + roman(target, key), func: 'Dominant', inKey: false, kind: 'secondary', relation: `Secondary dominant of ${chordName(target)}` };
  const from = borrowedFrom(c, key);
  const func = !tonal ? null : acc === 0 ? FUNC[deg] : deg === 1 || deg === 5 ? 'Predominant' : null;
  if (from) return { roman: plain, func, inKey: false, kind: 'borrowed', relation: `Borrowed from ${pretty(tonicName({ tonic: key.tonic, scale: from }))} ${scaleDef(from).name.replace(/ \(.*/, '').toLowerCase()}` };
  return { roman: plain, func: null, inKey: false, kind: 'chromatic', relation: 'Outside the key' };
}

/** Out-of-key chords worth browsing, grouped by where they come from. */
export const outsideKey = memo(keyId, (key: Key): { title: string; hint: string; chords: Chord[] }[] => {
  const rows = diatonic(key);
  const secondary = rows.map(triadOn).filter((t): t is Chord => !!t && (t.q === 'maj' || t.q === 'min') && chroma(t.root) !== mod12(key.tonic))
    .map((t) => { const r = Note.transpose(t.root, '5P'); return { root: Math.abs(accidentals(r)) > 1 ? Note.simplify(r) : r, q: '7' }; }).filter((c) => !inKey(c, key));
  const seen = new Set<string>(), groups = [{ title: 'Secondary dominants', hint: 'Each one leans into a chord from your key.', chords: secondary }];
  const side = scaleDef(key.scale).ivs.includes('3M') ? 'major' : 'minor';
  for (const id of [side, ...PARALLEL[side]]) {
    if (id === key.scale) continue;
    const k2 = { tonic: key.tonic, scale: id };
    const chords = diatonic(k2).map(triadOn).filter((c): c is Chord => !!c).map((c) => ({ ...c, root: spell(chroma(c.root), key) }))
      .filter((c) => { const id2 = chroma(c.root) + c.q; if (inKey(c, key) || seen.has(id2)) return false; seen.add(id2); return true; });
    if (chords.length) groups.push({ title: `From ${pretty(tonicName(k2))} ${scaleDef(id).name.replace(/ \(.*/, '').toLowerCase()}`, hint: 'Same home note, different scale.', chords });
  }
  return groups;
});

export function explain(c: Chord, key: Key): string[] {
  const a = analyze(c, key), out = [quality(c.q).about];
  if (a.kind === 'secondary') { const t = secondaryTarget(c, key)!; out.push(`It isn’t in the key, but it pulls toward ${chordName(t)}. Following it with ${chordName(t)} releases the tension.`); }
  else if (a.kind === 'borrowed') out.push(`${a.relation}. Borrowed chords change the color without losing the home note.`);
  else if (a.kind === 'chromatic') out.push('It sits outside the key, so it will stand out. That can be the point.');
  else if (a.func === 'Tonic') out.push('In this key it feels like home, or close to it. It can go almost anywhere next.');
  else if (a.func === 'Predominant') out.push('In this key it moves away from home and sets up a dominant chord.');
  else if (a.func === 'Dominant') out.push('In this key it builds tension that usually resolves to the home chord.');
  return out;
}
