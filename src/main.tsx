import { createRoot } from 'react-dom/client';
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import './styles.css';
import { autosave, markSaved, saveNow } from './actions';
import { untouchedDemo } from './demo';
import { engine } from './engine';
import { Doc, emptyDoc, parseDoc } from './model';
import { hosted, lastProject } from './storage';
import { useS } from './store';
import { App } from './ui/App';

const PREFS = ['snap', 'lock', 'ghosts', 'labels', 'metro', 'master', 'tips', 'moveKey', 'nOct', 'nVoicing', 'nInv', 'nVel', 'nLen', 'gen', 'view'] as const;
async function start(kept?: { doc?: unknown }) {
  let doc: Doc | null = null;
  try { if (kept?.doc) doc = parseDoc(kept.doc); } catch { /* fall through to storage */ }
  const fromStore = !doc;
  if (!doc) try { doc = await Promise.race([lastProject(), new Promise<null>((r) => setTimeout(r, 2500, null))]); } catch { useS.setState({ saved: 'off' }); }
  // Earlier versions opened on a demo. Anyone who never touched it gets the blank start too, once.
  try { if (!localStorage.getItem('chordkiln-blank')) { localStorage.setItem('chordkiln-blank', '1'); if (doc && fromStore && untouchedDemo(doc)) doc = null; } } catch { /* optional */ }
  const blank = !doc; doc ??= emptyDoc();
  if (blank || fromStore) markSaved(doc); // a blank song isn't stored until something is added
  useS.getState().load(doc);
  try { const p = JSON.parse(localStorage.getItem('chordkiln-prefs') ?? '{}'), cur = useS.getState() as any, ok: any = {}; for (const k of PREFS) if (k in p && (typeof p[k] === typeof cur[k] || k === 'nInv')) ok[k] = k === 'gen' ? { ...cur.gen, ...p.gen } : p[k]; if (ok.view !== 'detailed') delete ok.view; useS.setState(ok); } catch { /* preferences are optional */ }
  engine.volume = useS.getState().master;
  engine.connect(() => useS.getState().doc, () => useS.getState().metro, () => useS.getState().set({ playing: false }));
  useS.subscribe((s, o) => {
    if (s.doc !== o.doc) { if (s.doc.id !== o.doc.id) engine.silence(); engine.sync(s.doc); autosave(); }
    if (s.master !== o.master) engine.setVolume(s.master);
    if (PREFS.some((k) => s[k] !== o[k])) try { localStorage.setItem('chordkiln-prefs', JSON.stringify(Object.fromEntries(PREFS.map((k) => [k, s[k]])))); } catch { /* optional */ }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void saveNow(); });
  addEventListener('pagehide', () => void saveNow());
  createRoot(document.getElementById('root')!).render(<App />);
}
const hot = (window as any).claude?.hot;
hot?.snapshot?.(() => ({ doc: useS.getState().doc }));
if (hot?.ready) hot.ready(start); else void start(hot?.data);
if (!hosted && import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
