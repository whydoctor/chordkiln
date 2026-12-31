import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULTS } from '../presets';
import { Doc, PPQ, Track, barTicks, beatTicks, chordOf, clipAt, clipsEnd, keyOf, mapClips, mapTrack, moveClips, newTrack, snapTo, songEnd, starts, trackNotes, voicings } from '../model';
import { addChord, auditionClip } from '../actions';
import { engine } from '../engine';
import { useS } from '../store';
import { analyze, chordName, chordNotes } from '../theory/chords';
import { chroma, pretty } from '../theory/scales';
import { follower } from './follow';
import { nameWidth, tint } from './theme';
import { IBtn, Menu, Slider, drag } from './bits';

const ROLE = { melody: 'Melody', bass: 'Bass', arp: 'Arp', drums: 'Drums' };
export const viewEnd = (d: Doc) => Math.max(songEnd(d) + barTicks(d) * 2, barTicks(d) * 8);
function Mini({ d, t, z }: { d: Doc; t: Track; z: number }) {
  const notes = trackNotes(d, t);
  const path = useMemo(() => { if (!notes.length) return ''; let lo = 127, hi = 0; for (const n of notes) { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); } if (hi - lo < 8) { hi += 4; lo -= 4; } return notes.map((n) => `M${(n.t * z).toFixed(1)} ${(4 + (30 * (hi - n.p)) / (hi - lo)).toFixed(1)}h${Math.max(1.5, n.d * z - 1).toFixed(1)}`).join(''); }, [notes, z]);
  return <svg className="mini" width={viewEnd(d) * z} height={38}><path d={path} stroke={t.color} strokeWidth="2.5" fill="none" opacity={t.mute ? 0.3 : 0.9} /></svg>;
}
/** Lights the sounding chord on the timeline, and its button if it is on screen. */
function light(b: HTMLElement | null) {
  const doc = useS.getState().doc, h = engine.playing ? clipAt(doc.clips, engine.now()) : null, el = h ? b?.querySelectorAll('.clip')[h.i] ?? null : null, id = h?.clip.root ? chroma(h.clip.root) + h.clip.q : '';
  if (el && el.classList.contains('live') && lit === id) return; if (!el && !lit) return; lit = id;
  document.querySelectorAll('.live').forEach((x) => x !== el && x.classList.remove('live')); el?.classList.add('live'); if (id) document.querySelectorAll(`[data-ch="${id}"]`).forEach((x) => x.classList.add('live'));
}
let lit = '';
export function Arrange({ simple }: { simple?: boolean }) {
  const s = useS(), d = s.doc, [z, setZ] = useState(() => (innerWidth < 700 ? 0.04 : 0.058)), box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState<{ i: number; rep: boolean } | null>(null), st = starts(d.clips), key = keyOf(d), end = viewEnd(d), bar = barTicks(d), beat = beatTicks(d), W = end * z, vo = voicings(d);
  useEffect(() => { let id = 0; const fol = box.current && follower(box.current); const f = () => { const x = engine.now() * z; if (head.current) head.current.style.transform = `translateX(${x}px)`; const b = box.current; light(b); if (b && engine.playing) fol!.keep(x, b.clientWidth - ((b.querySelector('.th') as HTMLElement)?.offsetWidth ?? 0), 40); id = requestAnimationFrame(f); }; f(); return () => { cancelAnimationFrame(id); fol?.stop(); }; }, [z]);
  const tickAt = (e: { clientX: number }, el: Element) => Math.max(0, (e.clientX - el.getBoundingClientRect().left) / z);
  const where = (tick: number, forMove = false) => { let i = d.clips.length; for (let k = 0; k < d.clips.length; k++) { const f = (tick - st[k]) / d.clips[k].d; if (f < 1) { if (!forMove && f > 0.25 && f < 0.75) return { i: k, rep: true }; i = f < 0.5 ? k : k + 1; break; } } return { i, rep: false }; };
  const lane = useRef<HTMLDivElement>(null);

  /** Click or drag to move through the song. While playing, a drag jumps once, on release. */
  const ruler = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button || e.pointerType === 'touch') return; const el = e.currentTarget, go = (m: { clientX: number }) => engine.seek(Math.min(end, Math.floor(tickAt(m, el) / beat) * beat)); el.setPointerCapture(e.pointerId); let last: PointerEvent | null = null; go(e);
    el.onpointermove = (m) => { last = m; if (!engine.playing) go(m); };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; if (engine.playing && last) go(last); };
  };
  const tap = (e: React.MouseEvent<HTMLElement>) => { if ((e.nativeEvent as PointerEvent).pointerType === 'touch') engine.seek(Math.floor(tickAt(e, e.currentTarget) / beat) * beat); };
  const clipDown = (e: React.PointerEvent<HTMLElement>, id: string, edge: boolean) => {
    if (e.button) return; e.stopPropagation(); const el = e.currentTarget, x0 = e.clientX, base = useS.getState().doc; el.setPointerCapture(e.pointerId);
    let ids = new Set(s.clips); if (e.shiftKey || e.ctrlKey || e.metaKey) { ids.has(id) ? ids.delete(id) : ids.add(id); } else if (!ids.has(id) || edge) ids = new Set([id]);
    s.set({ clips: ids, focus: 'clips', rightTab: 'chord', notes: new Set() }); let moved = false, to = -1; const size = base.clips.find((c) => c.id === id)!.d;
    el.onpointermove = (m) => {
      if (Math.abs(m.clientX - x0) > 5) moved = true; if (!moved) return;
      if (edge) { const step = m.altKey ? PPQ / 4 : beat; s.preview(mapClips(base, new Set([id]), (c) => ({ ...c, d: Math.max(step, snapTo(size + (m.clientX - x0) / z, step)) }))); }
      else { const w = where(tickAt(m, lane.current!), true); to = w.i; setDrop(w); }
    };
    el.onpointerup = el.onpointercancel = (u) => { el.onpointermove = el.onpointerup = el.onpointercancel = null; setDrop(null); if (edge) { if (moved) s.settle(base); } else if (moved && to >= 0 && u.type === 'pointerup') s.edit((x) => moveClips(x, ids, to)); else if (!moved) { auditionClip(id); if (!e.shiftKey && !e.ctrlKey && !e.metaKey) s.set({ clips: new Set([id]) }); } };
  };
  const selTrack = (t: Track) => s.set({ track: t.id, notes: new Set(), focus: t.kind === 'chords' ? 'clips' : 'roll', rightTab: 'track' });
  const dropX = drop && (drop.rep ? st[drop.i] : drop.i < st.length ? st[drop.i] : clipsEnd(d.clips)) * z;
  const zoom = (f: number) => setZ((v) => Math.min(0.4, Math.max(0.015, v * f)));
  const volume = (t: Track) => <Slider cls="tv" label={`${t.name} volume`} title={`${t.name} volume, ${t.vol.toFixed(1)} dB`} value={t.vol} min={-40} max={6} step={0.5} fmt={(n) => (n > 0 ? '+' : '') + Math.round(n)} apply={(x, n) => mapTrack(x, t.id, (y) => ({ ...y, vol: n }))} />;
  const mute = (t: Track) => <button className={'ms' + (t.mute ? ' m' : '')} aria-pressed={t.mute} title={`Mute ${t.name}`} aria-label={`Mute ${t.name}`} onClick={() => s.edit((x) => mapTrack(x, t.id, (y) => ({ ...y, mute: !y.mute })))}>M</button>;
  const header = (t: Track) => simple ? <div className="th" style={{ ['--c' as string]: t.color }}><div className="tl"><div className="tn" title={t.name}><b>{t.kind === 'chords' ? 'Chords' : t.role ? ROLE[t.role] : t.name}</b></div>{volume(t)}</div>{mute(t)}</div> : <div className={'th' + (t.id === s.track ? ' on' : '')} style={{ ['--c' as string]: t.color }}><div className="tl"><button className="tn" title={`${t.name}: ${DEFAULTS[t.inst].name}`} onClick={() => selTrack(t)} aria-pressed={t.id === s.track}><b>{t.name}</b></button>{volume(t)}</div>
    {mute(t)}<button className={'ms' + (t.solo ? ' s' : '')} aria-pressed={t.solo} title={`Solo ${t.name}`} aria-label={`Solo ${t.name}`} onClick={() => s.edit((x) => mapTrack(x, t.id, (y) => ({ ...y, solo: !y.solo })))}>S</button></div>;
  const grid = { backgroundImage: `repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px ${bar * z}px)` };
  const every = Math.max(1, Math.ceil(26 / (bar * z)));
  return <section className="arr" aria-label={simple ? 'Your chords' : 'Arrangement'}>
    <div className="scroller" ref={box} onWheel={(e) => { if (e.ctrlKey || e.metaKey) zoom(e.deltaY < 0 ? 1.12 : 0.89); }}>
      <div className="rows" style={{ width: `calc(var(--head) + ${W}px)` }}>
        <div className="row rul"><div className="th tools"><Menu label="Add track">{(close) => Object.entries(DEFAULTS).map(([id, p]) => <button key={id} onClick={() => { const t = newTrack(id, p.name, d.tracks.length); s.edit((x) => ({ ...x, tracks: [...x.tracks, t] })); s.set({ track: t.id, focus: 'roll', rightTab: 'track', notes: new Set() }); close(); }}>{p.name}</button>)}</Menu><IBtn n="minus" label="Zoom timeline out" onClick={() => zoom(0.8)} /><IBtn n="plus" label="Zoom timeline in" onClick={() => zoom(1.25)} /></div>
          <div className="ruler" title="Click to jump to that part of the song" onPointerDown={ruler} onClick={tap}>{Array.from({ length: Math.ceil(end / bar) }, (_, i) => i % every === 0 && <span key={i} style={{ left: i * bar * z }}>{i + 1}</span>)}</div></div>
        <div className="row chords">{header(d.tracks[0])}
          <div className="lane" ref={lane} style={grid} onPointerDown={() => s.set({ clips: new Set(), focus: 'clips' })} onDragOver={(e) => { if (drag.chord) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDrop(where(tickAt(e, e.currentTarget))); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null); }} onDrop={(e) => { e.preventDefault(); const w = where(tickAt(e, e.currentTarget)); if (drag.chord) addChord(drag.chord, w.i, w.rep); drag.chord = null; setDrop(null); }}>
            {d.clips.map((c, i) => { const ch = chordOf(c), w = c.d * z, a = ch && analyze(ch, key, vo[i].inversion); return <div key={c.id} role="button" tabIndex={0} aria-pressed={s.clips.has(c.id)} aria-label={ch ? `${chordName(ch)}, ${a!.roman}, ${c.d / beat} beats` : 'Rest'} className={`clip${ch ? '' : ' rest'}${a && !a.inKey ? ' out' : ''}${s.clips.has(c.id) ? ' sel' : ''}`} style={{ left: st[i] * z, width: w - 4, ...(ch ? { ...tint(ch, d.tonic), ...nameWidth(chordName(ch)) } : {}) }} title={ch ? chordNotes(ch).map(pretty).join(' ') : 'Rest'} onPointerDown={(e) => clipDown(e, c.id, false)} onKeyDown={(e) => { if (e.key === 'Enter') { s.set({ clips: new Set([c.id]), focus: 'clips', rightTab: 'chord' }); auditionClip(c.id); } }}>
              {w > 26 && <b>{ch ? chordName(ch) : 'Rest'}</b>}{w > 40 && a && <span>{a.roman}</span>}{w > 56 && <small>{+(c.d / beat).toFixed(2)} beats</small>}<i className="edge" onPointerDown={(e) => clipDown(e, c.id, true)} /></div>; })}
            {!d.clips.length && <p className="empty">{simple ? 'Press Generate for an idea, or pick a chord below and press Add.' : 'Drag a chord here, double-click one in the chord panel, or press Random or Genres.'}</p>}
            {drop && <i className={'drop' + (drop.rep ? ' rep' : '')} style={{ left: dropX!, width: drop.rep ? d.clips[drop.i].d * z - 2 : 3 }} />}
          </div></div>
        {d.tracks.slice(1).map((t) => <div className="row" key={t.id}>{header(t)}<div className="lane" style={{ ...grid, }} title={simple ? 'Click to jump to that part of the song' : undefined} onClick={(e) => { if (simple) engine.seek(Math.floor(tickAt(e, e.currentTarget) / beat) * beat); }} onPointerDown={() => { if (!simple) selTrack(t); }}><Mini d={d} t={t} z={z} /></div></div>)}
        <div className="phwrap"><div className="ph" ref={head} /></div>
      </div>
    </div>
  </section>;
}
