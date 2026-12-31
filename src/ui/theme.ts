import { Chord } from '../theory/chords';
import { chroma, mod12 } from '../theory/scales';

/** One color for each half step above the key's home note, so chords with the same root always match. */
const STEP = ['#b096ff', '#d98cff', '#ff8acb', '#ff8c9e', '#ffd95a', '#b0e85c', '#66e08f', '#45dcc3', '#4fd0f7', '#63b5ff', '#7da2ff', '#a3a0ff'];
export const chordColor = (c: Pick<Chord, 'root'>, tonic: number) => STEP[mod12(chroma(c.root) - tonic)];
export const tint = (c: Pick<Chord, 'root'>, tonic: number) => ({ ['--t' as string]: chordColor(c, tonic) });

/** Rough width of a chord name in ems, used to size it to its button. */
export const nameWidth = (s: string, notes = '') => ({ ['--m' as string]: (notes.length * 0.62 - (notes.match(/[ ♭♯]/g)?.length ?? 0) * 0.27 + 0.1).toFixed(2), ['--n' as string]: ([...s].reduce((w, c) => w + (/[mM]/.test(c) ? 0.92 : /[()\/♭♯i]/.test(c) ? 0.42 : 0.62), 0) + 0.1).toFixed(2) });

const NAMES = ['g0', 'g1', 'g2', 'g3', 'out', 'line', 'ink', 'dim', 'acc', 'hot', 'on'] as const;
let kept: Record<(typeof NAMES)[number], string> | null = null;
/** The page's colors, for canvas drawing. */
export function colors() {
  if (!kept) { const st = getComputedStyle(document.documentElement); kept = Object.fromEntries(NAMES.map((n) => [n, st.getPropertyValue('--' + n).trim()])) as never; }
  return kept!;
}
