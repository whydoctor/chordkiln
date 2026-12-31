import { ReactNode, useEffect, useRef, useState } from 'react';
import { Doc } from '../model';
import { useS } from '../store';
import { Chord, chordName } from '../theory/chords';

const P: Record<string, string> = {
  play: 'M4 2.5v11l9-5.5z', pause: 'M4 3h3v10H4zM9 3h3v10H9z', stop: 'M3.5 3.5h9v9h-9z', undo: 'M6 3 2.5 6.5 6 10M3 6.5h6a4 4 0 0 1 0 8H7', redo: 'M10 3l3.5 3.5L10 10M13 6.5H7a4 4 0 0 0 0 8h2',
  loop: 'M11 1.5 13.5 4 11 6.5M13 4H5a3 3 0 0 0-3 3v1M5 14.5 2.5 12 5 9.5M3 12h8a3 3 0 0 0 3-3V8', metro: 'M5.5 2h5l2.5 12H3zM8 11l4.5-7', draw: 'M2.5 13.5 3 10.5 11 2.5l2.5 2.5-8 8z', select: 'M2.5 2.5h3M8 2.5h2M13.5 2.5v3M13.5 8v2M13.5 13.5h-3M8 13.5H6M2.5 13.5v-3M2.5 8V6', erase: 'M6 13.5 2 9.5l7-7 5 5-6 6zM5.5 6l5 5',
  dice: 'M2.5 2.5h11v11h-11zM5.5 5.5h.01M10.5 5.5h.01M8 8h.01M5.5 10.5h.01M10.5 10.5h.01', plus: 'M8 3v10M3 8h10', minus: 'M3 8h10', left: 'M2.5 2.5h11v11h-11zM6 2.5v11', right: 'M2.5 2.5h11v11h-11zM10 2.5v11', help: 'M5.5 6a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M8 12.4v.6', trash: 'M3 4.5h10M6 4.5v-2h4v2M4.5 4.5l.5 9h6l.5-9', up: 'M4 10l4-4 4 4', down: 'M4 6l4 4 4-4', x: 'M4 4l8 8M12 4l-8 8',
};
const FILL = new Set(['play', 'pause', 'stop']);
export const Icon = ({ n }: { n: string }) => <svg className="ic" viewBox="0 0 16 16" aria-hidden="true"><path d={P[n]} fill={FILL.has(n) ? 'currentColor' : 'none'} stroke={FILL.has(n) ? 'none' : 'currentColor'} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" /></svg>;
export const IBtn = ({ n, label, on, ...r }: { n: string; label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={'ib' + (on ? ' on' : '')} title={label} aria-label={label} aria-pressed={on} {...r}><Icon n={n} /></button>;

export const Field = ({ label, children, title }: { label: string; children: ReactNode; title?: string }) => <label className="field" title={title}><span>{label}</span>{children}</label>;

export function NumField({ id, value, min, max, step = 1, onSet, label }: { id: string; value: number; min: number; max: number; step?: number; onSet: (n: number) => void; label: string }) {
  const [txt, setTxt] = useState<string | null>(null);
  const done = () => { if (txt !== null) { const n = parseFloat(txt); if (isFinite(n) && n !== value) onSet(Math.min(max, Math.max(min, n))); setTxt(null); } };
  return <input id={id} type="number" aria-label={label} title={label} min={min} max={max} step={step} value={txt ?? value} onChange={(e) => { const native = e.nativeEvent as InputEvent; if (native.inputType) setTxt(e.target.value); else { setTxt(null); onSet(Math.min(max, Math.max(min, +e.target.value))); } }} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { done(); e.currentTarget.blur(); } }} />;
}
/** A slider whose whole drag is one undo step. */
export function Slider({ label, value, min, max, step = 0.01, log, fmt, apply, title, cls = '' }: { label: string; value: number; min: number; max: number; step?: number; log?: boolean; fmt: (n: number) => string; apply: (d: Doc, v: number) => Doc; title?: string; cls?: string }) {
  const base = useRef<Doc | null>(null), { preview, settle } = useS.getState();
  const to = (v: number) => (log ? Math.log(v / min) / Math.log(max / min) : v), from = (x: number) => (log ? min * Math.pow(max / min, x) : x);
  const end = () => { if (base.current) { settle(base.current); base.current = null; } };
  return <label className={'slider ' + cls} title={title}><span>{label}</span><input type="range" min={log ? 0 : min} max={log ? 1 : max} step={log ? 0.005 : step} value={to(value)} aria-valuetext={fmt(value)}
    onChange={(e) => { base.current ??= useS.getState().doc; preview(apply(base.current, from(+e.target.value))); }} onPointerUp={end} onKeyUp={end} onBlur={end} /><output>{fmt(value)}</output></label>;
}
export function Menu({ label, children, cls = '' }: { label: ReactNode; children: (close: () => void) => ReactNode; cls?: string }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, [open]);
  return <div className={'menu ' + cls} ref={ref}><button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{label}<Icon n="down" /></button>{open && <div className="pop">{children(() => setOpen(false))}</div>}</div>;
}
export function Dialog({ title, onClose, children, wide }: { wide?: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className={wide ? 'wide' : undefined} aria-label={title} onClose={onClose} onPointerDown={(e) => { if (e.target === ref.current) ref.current?.close(); }}><div className="dlg"><header><h2>{title}</h2><IBtn n="x" label="Close" onClick={() => ref.current?.close()} /></header>{children}</div></dialog>;
}
export const Star = ({ label }: { label?: string }) => <svg className="star" viewBox="0 0 20 20" role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label}><path d="M10 1.8l2.4 5.1 5.6.7-4.1 3.9 1.1 5.5-5-2.7-5 2.7 1.1-5.5L2 7.6l5.6-.7z" /></svg>;
export const Credit = () => <p className="credit">Created by Cody Cantrell</p>;
/** The chord being dragged out of the palette (browsers hide drag data until the drop). */
export const drag: { chord: Chord | null } = { chord: null };
export const chordDrag = (c: Chord) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { drag.chord = c; e.dataTransfer.setData('text/plain', chordName(c)); e.dataTransfer.effectAllowed = 'copy'; }, onDragEnd: () => { drag.chord = null; } });
