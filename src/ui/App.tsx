import { useEffect, useRef, useState } from 'react';
import { copy, deleteSelection, duplicate, nudge, paste, saveNow, selectAll, stop, togglePlay } from '../actions';
import { Doc, PPQ, emptyDoc, parseDoc, uid } from '../model';
import { listProjects, removeProject, saveProject } from '../storage';
import { useS } from '../store';
import { demoDoc } from '../demo';
import { Arrange } from './Arrange';
import { Credit, Dialog, IBtn } from './bits';
import { Genres } from './Genres';
import { Inspector } from './Inspector';
import { Palette } from './Palette';
import { Simple } from './Simple';
import { Roll } from './Roll';
import { Toolbar } from './Toolbar';

function Projects({ close }: { close: () => void }) {
  const s = useS(), [rows, setRows] = useState<Awaited<ReturnType<typeof listProjects>> | null>(null), [sure, setSure] = useState(''), file = useRef<HTMLInputElement>(null);
  const load = () => listProjects().then(setRows).catch(() => setRows([]));
  useEffect(() => { void saveNow().then(load); }, []);
  const open = async (d: Doc) => { await saveNow(); stop(); s.load(d); void saveNow(); close(); };
  const read = async (f?: File) => { if (!f) return; try { const d = parseDoc(JSON.parse(await f.text())); if (rows?.some((r) => r.id === d.id)) { d.id = uid(); d.name += ' (imported)'; } await open(d); s.say(`Opened “${d.name}”`); } catch (e) { s.say(e instanceof SyntaxError ? 'That file isn’t a ChordKiln project.' : (e as Error).message); close(); } };
  return <Dialog title="Projects" onClose={close}>
    <div className="acts wrap"><button className="btn hot" onClick={() => open(emptyDoc())}>New blank project</button><button className="btn" onClick={async () => { const d = { ...s.doc, id: uid(), name: s.doc.name + ' copy' }; await open(d); s.say(`Now editing “${d.name}”`); }}>Save as a copy</button><button className="btn" onClick={() => file.current?.click()}>Open a project file</button><button className="btn" onClick={() => open(demoDoc())}>Open the demo</button><input ref={file} type="file" accept=".json,.chordkiln,application/json" hidden onChange={(e) => read(e.target.files?.[0])} /></div>
    <ul className="plist">{rows?.map((r) => <li key={r.id} className={r.id === s.doc.id ? 'cur' : ''}><button className="open" onClick={() => (r.id === s.doc.id ? close() : open(parseDoc(r.doc)))}><b>{r.name}</b><small>{r.id === s.doc.id ? 'Open now' : new Date(r.updated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</small></button>
      <button className="btn" onClick={async () => { await saveProject({ ...parseDoc(r.doc), id: uid(), name: r.name + ' copy' }); await saveNow(); void load(); }}>Duplicate</button>
      {r.id !== s.doc.id && (sure === r.id ? <button className="btn danger" onClick={async () => { await removeProject(r.id); setSure(''); void load(); }}>Delete for good</button> : <IBtn n="trash" label={`Delete ${r.name}`} onClick={() => setSure(r.id)} />)}</li>)}</ul>
    {rows && !rows.length && <p className="tip">{s.saved === 'off' ? 'This browser isn’t storing projects. Use Export to save a project file.' : 'Nothing saved yet. Your song is saved here as soon as you add something.'}</p>}
    <p className="tip">Projects are kept in this browser only. Export a project file to back one up or move it.</p></Dialog>;
}
const KEYS = [['Space', 'Play or pause'], ['Ctrl+S', 'Save'], ['Ctrl+Z, Ctrl+Y', 'Undo, redo'], ['Ctrl+C, Ctrl+V', 'Copy, paste. Notes paste at the playhead.'], ['Ctrl+D', 'Duplicate'], ['Ctrl+A', 'Select all chords or notes'], ['Delete', 'Delete the selection'], ['Arrow keys', 'Move selected notes. Shift moves by an octave or a beat.'], ['Esc', 'Clear the selection'], ['Right-click', 'Erase notes'], ['Ctrl+drag', 'Select a box of notes'], ['Alt while dragging', 'Ignore snap'], ['Ctrl+wheel, Alt+wheel', 'Zoom time, zoom rows']];
function Help({ close }: { close: () => void }) {
  const s = useS();
  return <Dialog title="Shortcuts and tips" onClose={close}><dl className="keys">{KEYS.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
    <h3>Chord colors</h3><p>Color shows how far a chord’s root is from your home note, so chords built on the same note always match.</p><h3>Piano roll rows</h3><p>Each chord tints the rows below it with its own color. The brightest rows, with a solid edge, are the chord’s root. Softer rows are its other notes. Rows with a dotted edge are extensions such as the 9th. Plain rows are in the scale, and the darkest rows are outside it. The numbers show each note’s place in the chord.</p>
    <h3>Into FL Studio</h3><p>Export all tracks as MIDI, then in FL Studio use File, Import, MIDI file.</p>
    <label className="chk"><input id="tips" type="checkbox" checked={s.tips} onChange={(e) => s.set({ tips: e.target.checked })} />Show theory explanations and tips</label><Credit /></Dialog>;
}
export function App() {
  const s = useS(), [dlg, setDlg] = useState<'projects' | 'genres' | 'help' | null>(null), [split, setSplit] = useState(0.42), mid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, S = useS.getState(), ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 's') { e.preventDefault(); void saveNow(true); return; }
      if (document.querySelector('dialog[open]')) return;
      const typing = el.matches('textarea,select,[contenteditable],input:not([type=checkbox]):not([type=range])'); if (typing) return;
      const go = (fn: () => void) => { e.preventDefault(); fn(); };
      if (e.key === ' ') { if (el.closest('button,summary')) (el as HTMLElement).blur(); if (!e.repeat) go(togglePlay); else e.preventDefault(); }
      else if (ctrl && k === 'z') go(e.shiftKey ? S.redo : S.undo); else if (ctrl && k === 'y') go(S.redo); else if (ctrl && k === 'c') { if (!getSelection()?.toString()) go(copy); } else if (ctrl && k === 'v') go(paste); else if (ctrl && k === 'd') go(duplicate); else if (ctrl && k === 'a') go(selectAll);
      else if (e.key === 'Delete' || e.key === 'Backspace') go(deleteSelection); else if (e.key === 'Escape') S.set({ notes: new Set(), clips: new Set() });
      else if (e.key.startsWith('Arrow') && !el.matches('input') && S.focus === 'roll' && S.notes.size) { const h = e.shiftKey ? PPQ : S.snap || PPQ / 8, p = e.shiftKey ? 12 : 1; go(() => nudge(e.key === 'ArrowLeft' ? -h : e.key === 'ArrowRight' ? h : 0, e.key === 'ArrowUp' ? p : e.key === 'ArrowDown' ? -p : 0)); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (S.focus !== 'clips' || !S.clips.size || el.matches('input')) return; const l = S.doc.clips, i = l.findIndex((c) => S.clips.has(c.id)), n = l[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (n) go(() => S.set({ clips: new Set([n.id]) })); }
    };
    // Space toggles playback, so keep it from also pressing a focused button on key-up.
    const up = (e: KeyboardEvent) => { if (e.key === ' ' && (e.target as HTMLElement).closest('button')) e.preventDefault(); };
    addEventListener('keydown', f); addEventListener('keyup', up); return () => { removeEventListener('keydown', f); removeEventListener('keyup', up); };
  }, []);
  const size = (y: number) => { const r = mid.current!.getBoundingClientRect(); setSplit(Math.min(0.75, Math.max(0.18, (y - r.top) / r.height))); };
  const dialogs = <>{dlg === 'projects' && <Projects close={() => setDlg(null)} />}{dlg === 'genres' && <Genres close={() => setDlg(null)} />}{dlg === 'help' && <Help close={() => setDlg(null)} />}
    <div className="toast" role="status">{s.toast && <span>{s.toast}</span>}</div></>;
  const bar = <Toolbar openProjects={() => setDlg('projects')} openGenres={() => setDlg('genres')} openHelp={() => setDlg('help')} />;
  if (s.view === 'simple') return <Simple bar={bar}>{dialogs}</Simple>;
  return <div className={`app${s.left ? '' : ' nol'}${s.right ? '' : ' nor'} p-${s.pane}`}>
    {bar}
    {s.left && <Palette />}
    <main ref={mid} style={{ ['--split' as string]: split * 100 + '%' }}><Arrange />
      <div className="divider" role="separator" aria-orientation="horizontal" aria-label="Resize timeline and piano roll" aria-valuenow={Math.round(split * 100)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.stopPropagation(); e.preventDefault(); setSplit((v) => Math.min(0.75, Math.max(0.18, v + (e.key === 'ArrowUp' ? -0.04 : 0.04)))); } }} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => { if (e.buttons) size(e.clientY); }} />
      <Roll /></main>
    {s.right && <Inspector />}
    <nav className="panes" aria-label="Panels">{([['palette', 'Chords'], ['notes', 'Notes'], ['details', 'Details']] as const).map(([id, n]) => <button key={id} aria-pressed={s.pane === id} onClick={() => s.set({ pane: id, left: true, right: true })}>{n}</button>)}</nav>
    {dialogs}
  </div>;
}
