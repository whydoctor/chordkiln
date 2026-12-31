export interface Params { wave: OscillatorType; a: number; d: number; s: number; r: number; cut: number; q: number; rev: number; del: number }
/** Extra oscillators as [frequency ratio, detune in cents, level]; fm as [ratio, depth, decay seconds]. */
export interface Preset { name: string; vol: number; gain: number; stack: [number, number, number][]; fm?: [number, number, number]; sweep: number; params: Params }
const p = (wave: OscillatorType, a: number, d: number, s: number, r: number, cut: number, q: number, rev: number, del: number): Params => ({ wave, a, d, s, r, cut, q, rev, del });

export const DEFAULTS: Record<string, Preset> = {
  piano: { name: 'Synth piano', vol: -6, gain: 0.62, stack: [[1, 0, 1], [1, 4, 0.5], [2, 0, 0.18]], fm: [3, 0.5, 0.12], sweep: 2.5, params: p('triangle', 0.003, 1.3, 0.08, 0.35, 2600, 0.5, 0.2, 0) },
  epiano: { name: 'Electric piano', vol: -6, gain: 0.62, stack: [[1, 0, 1], [1, 6, 0.4]], fm: [14, 0.35, 0.09], sweep: 1, params: p('sine', 0.004, 1.6, 0.18, 0.4, 5000, 0.4, 0.25, 0.08) },
  analog: { name: 'Analog synth', vol: -9, gain: 0.52, stack: [[1, -7, 1], [1, 7, 1], [0.5, 0, 0.4]], sweep: 1.4, params: p('sawtooth', 0.02, 0.5, 0.6, 0.3, 1800, 2, 0.2, 0.1) },
  lead: { name: 'Lead synth', vol: -10, gain: 0.6, stack: [[1, 0, 1], [1, 9, 0.6]], sweep: 1.2, params: p('square', 0.008, 0.25, 0.65, 0.18, 3200, 1.5, 0.2, 0.22) },
  bass: { name: 'Bass synth', vol: -5, gain: 0.55, stack: [[1, 0, 1], [0.5, 0, 0.5]], sweep: 2.2, params: p('sawtooth', 0.006, 0.3, 0.55, 0.1, 520, 3, 0, 0) },
  pad: { name: 'Atmospheric pad', vol: -10, gain: 0.42, stack: [[1, -11, 1], [1, 11, 1], [2, 4, 0.25]], sweep: 0, params: p('sawtooth', 0.6, 1, 0.8, 1.6, 1200, 0.7, 0.55, 0.12) },
  pluck: { name: 'Pluck', vol: -6, gain: 1.3, stack: [[1, 0, 1], [2, 3, 0.3]], sweep: 3.5, params: p('sawtooth', 0.002, 0.28, 0.02, 0.22, 1100, 2.5, 0.25, 0.25) },
  organ: { name: 'Organ', vol: -10, gain: 0.46, stack: [[1, 0, 1], [2, 0, 0.6], [3, 0, 0.35], [4, 0, 0.2]], sweep: 0, params: p('sine', 0.008, 0.1, 1, 0.06, 7000, 0.3, 0.2, 0) },
  drums: { name: 'Drum kit', vol: -4, gain: 0.9, stack: [], sweep: 0, params: p('sine', 0.001, 0.3, 0, 0.1, 18000, 0.3, 0.08, 0) },
};
/** General MIDI drum notes, so exported parts line up with most drum kits. */
export const DRUMS: [number, string][] = [[49, 'Crash'], [51, 'Ride'], [50, 'High tom'], [45, 'Low tom'], [46, 'Open hat'], [42, 'Closed hat'], [39, 'Clap'], [37, 'Rim'], [38, 'Snare'], [36, 'Kick']];
