import { create } from 'zustand';
import { Clip, Doc, NoteEv, PPQ, emptyDoc } from './model';
import { GenOptions } from './generate';
import { Chord } from './theory/chords';
import type { Theme } from './ui/theme';
import { Voicing } from './theory/voicing';

const LIMIT = 200;
export interface History { doc: Doc; past: Doc[]; future: Doc[] }
export const pushed = (h: History, doc: Doc, base = h.doc): History => (doc === base ? h : { doc, past: [...h.past.slice(1 - LIMIT), base], future: [] });
export const undone = (h: History): History => (h.past.length ? { doc: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.doc, ...h.future] } : h);
export const redone = (h: History): History => (h.future.length ? { doc: h.future[0], past: [...h.past, h.doc], future: h.future.slice(1) } : h);

export type Tool = 'draw' | 'select' | 'erase';
export type Labels = 'names' | 'intervals' | 'degrees' | 'off';
export interface Ui {
  track: string; clips: Set<string>; notes: Set<string>; focus: 'clips' | 'roll'; tool: Tool; snap: number; lock: boolean; ghosts: boolean; labels: Labels;
  view: 'simple' | 'detailed'; theme: Theme;
  playing: boolean; metro: boolean; master: number; tips: boolean; moveKey: boolean; left: boolean; right: boolean; rightTab: 'chord' | 'track'; pane: 'palette' | 'notes' | 'details';
  picked: Chord | null; nOct: number; nVoicing: Voicing; nInv: number | null; nVel: number; nLen: number; gen: GenOptions;
  toast: string; saved: 'saved' | 'saving' | 'off'; clipBoard: Clip[]; noteBoard: NoteEv[];
}
export interface State extends History, Ui {
  set: (u: Partial<Ui>) => void;
  /** One undoable edit. */
  edit: (f: (d: Doc) => Doc) => void;
  /** Live change during a drag; not yet in history. */
  preview: (doc: Doc) => void;
  /** Ends a drag as a single undo step from where it began. */
  settle: (base: Doc) => void;
  undo: () => void; redo: () => void; load: (doc: Doc) => void; say: (m: string) => void;
}
const first = emptyDoc();
let timer = 0;
const tidy = (s: State, doc: Doc) => {
  const c = new Set(doc.clips.map((x) => x.id));
  return { track: doc.tracks.some((t) => t.id === s.track) ? s.track : doc.tracks[0].id, clips: new Set([...s.clips].filter((x) => c.has(x))), notes: new Set<string>() };
};
export const useS = create<State>((set, get) => ({
  doc: first, past: [], future: [],
  track: first.tracks[0].id, clips: new Set(), notes: new Set(), focus: 'clips', tool: 'draw', snap: PPQ / 4, lock: false, ghosts: true, labels: 'names',
  view: 'simple', theme: 'purple',
  playing: false, metro: false, master: 0.8, tips: true, moveKey: true, left: true, right: typeof innerWidth === 'undefined' || innerWidth > 1180 || innerWidth <= 860, rightTab: 'chord', pane: 'palette',
  picked: null, nOct: 4, nVoicing: 'close', nInv: null, nVel: 0.75, nLen: PPQ * 4, gen: { bars: 4, chords: true, melody: true, bass: true, arp: false, drums: false, style: 'any', append: false, play: true, bpm: null, mood: 'any', key: null, sounds: true }, toast: '', saved: 'saved', clipBoard: [], noteBoard: [],
  set: (u) => set(u),
  edit: (f) => set((s) => pushed(s, f(s.doc))),
  preview: (doc) => set({ doc }),
  settle: (base) => set((s) => pushed(s, s.doc, base)),
  undo: () => set((s) => { const h = undone(s); return h === s ? s : { ...h, ...tidy(s, h.doc) }; }),
  redo: () => set((s) => { const h = redone(s); return h === s ? s : { ...h, ...tidy(s, h.doc) }; }),
  load: (doc) => set({ doc, past: [], future: [], track: doc.tracks[0].id, clips: new Set(), notes: new Set(), picked: null }),
  say: (toast) => { set({ toast }); clearTimeout(timer); timer = window.setTimeout(() => get().toast === toast && set({ toast: '' }), 3500); },
}));
