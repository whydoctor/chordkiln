import { Key, scaleDef } from './theory/scales';

/**
 * Moods as leanings, not rules. The scale does most of the work.
 * Home notes follow common habits: open, bright keys for lighter moods and flatter ones for darker moods.
 */
export interface Mood { id: string; name: string; scales: string[]; tonics: number[] }
const BRIGHT = [0, 2, 4, 7, 9], WARM = [0, 3, 5, 8, 10], LOW = [0, 1, 2, 3, 4, 5], SOFT = [2, 4, 7, 9, 11];
export const MOODS: Mood[] = [
  { id: 'happy', name: 'Happy', scales: ['major', 'major', 'mixolydian'], tonics: BRIGHT },
  { id: 'hopeful', name: 'Hopeful', scales: ['major', 'lydian'], tonics: BRIGHT },
  { id: 'triumphant', name: 'Triumphant', scales: ['major', 'mixolydian', 'lydian'], tonics: [0, 2, 3, 10] },
  { id: 'romantic', name: 'Romantic', scales: ['major', 'harmonic-major'], tonics: WARM },
  { id: 'calm', name: 'Calm', scales: ['major', 'lydian'], tonics: WARM },
  { id: 'dreamy', name: 'Dreamy', scales: ['lydian', 'lydian', 'major'], tonics: [1, 3, 5, 8, 9] },
  { id: 'nostalgic', name: 'Nostalgic', scales: ['major', 'mixolydian', 'dorian'], tonics: [0, 5, 7, 10] },
  { id: 'atmospheric', name: 'Atmospheric', scales: ['dorian', 'lydian', 'minor'], tonics: SOFT },
  { id: 'melancholic', name: 'Melancholic', scales: ['minor', 'dorian', 'harmonic-minor'], tonics: SOFT },
  { id: 'sad', name: 'Sad', scales: ['minor'], tonics: [0, 2, 4, 7, 9, 11] },
  { id: 'mysterious', name: 'Mysterious', scales: ['harmonic-minor', 'hungarian-minor', 'melodic-minor'], tonics: LOW },
  { id: 'tense', name: 'Tense', scales: ['phrygian', 'hungarian-minor', 'phrygian-dominant'], tonics: LOW },
  { id: 'dark', name: 'Dark', scales: ['phrygian', 'harmonic-minor', 'minor'], tonics: LOW },
  { id: 'aggressive', name: 'Aggressive', scales: ['phrygian', 'phrygian-dominant', 'minor'], tonics: [1, 2, 3, 4] },
  { id: 'epic', name: 'Epic', scales: ['minor', 'harmonic-minor', 'dorian'], tonics: [0, 2, 4, 5] },
];
export const mood = (id: string) => MOODS.find((m) => m.id === id) ?? null;
/** A key that suits the mood, different from the one given. */
export function moodKey(id: string, not: Key, r: () => number = Math.random): Key | null {
  const m = mood(id); if (!m) return null;
  const all = m.scales.flatMap((scale) => m.tonics.map((tonic) => ({ tonic, scale }))).filter((k) => k.tonic !== not.tonic || scaleDef(k.scale).id !== scaleDef(not.scale).id);
  return all[Math.floor(r() * all.length)];
}
export const fits = (id: string, k: Key) => mood(id)?.scales.includes(k.scale) ?? true;
