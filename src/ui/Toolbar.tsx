import { useEffect, useRef, useState } from 'react';
import { engine } from '../engine';
import { GENRES, genre } from '../genres';
import { MOODS, fits, mood, moodKey } from '../moods';
import { barTicks, beatTicks, keyOf, setKey, trackNotes } from '../model';
import { exportFile, isFresh, nextBpm, randomIdea, saveNow, stop, toggleLoop, togglePlay } from '../actions';
import { useS } from '../store';
import { SCALES, pretty, tonicName } from '../theory/scales';
import { IBtn, Icon, Menu, NumField } from './bits';

/** The kiln keeps time: it bobs on each beat and opens its mouth while music plays. */
function Mascot() {
  const body = useRef<SVGGElement>(null), mouth = useRef<SVGPathElement>(null);
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)'); let id = 0, still = true;
    const f = () => { if (engine.playing && !calm.matches) { const b = beatTicks(useS.getState().doc), k = Math.pow(1 - (engine.now() % b) / b, 2); body.current?.setAttribute('style', `transform:scale(${1 + 0.09 * k},${1 - 0.13 * k})`); mouth.current?.setAttribute('d', `M11 20h10v${1.5 + 5 * k}a5 3.4 0 0 1-10 0z`); still = false; } else if (!still) { still = true; body.current?.removeAttribute('style'); mouth.current?.setAttribute('d', SMILE); } id = requestAnimationFrame(f); };
    f(); return () => cancelAnimationFrame(id);
  }, []);
  return <svg viewBox="0 0 32 32" aria-hidden="true"><g ref={body} className="kiln"><path className="body" d="M3 29V15a13 13 0 0 1 26 0v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle className="eye" cx="11" cy="14" r="2.3" /><circle className="eye" cx="21" cy="14" r="2.3" /><path ref={mouth} className="mouth" d={SMILE} /></g></svg>;
}
const SMILE = 'M11 20h10a5 5 0 0 1-10 0z';
function Position() {
  const ref = useRef<HTMLOutputElement>(null);
  useEffect(() => { let id = 0, last = ''; const f = () => { const d = useS.getState().doc, t = engine.now(), bar = barTicks(d), s = `${Math.floor(t / bar) + 1}.${Math.floor((t % bar) / beatTicks(d)) + 1}`; if (s !== last && ref.current) ref.current.textContent = last = s; id = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(id); }, []);
  return <output className="pos" ref={ref} title="Bar and beat" aria-label="Bar and beat" />;
}
export function Random({ panel }: { panel?: boolean }) {
  const s = useS(), g = s.gen, d = s.doc, gr = genre(g.style), m = mood(g.mood ?? 'any'), own = keyOf(d), fresh = isFresh(g), k = g.key ?? own, newKey = k.tonic !== own.tonic || k.scale !== own.scale, bpm = nextBpm(d, g);
  const anyKey = g.mood === 'any' && fresh && !g.key, up = (x: Partial<typeof g>) => s.set({ gen: { ...g, ...x } }), got = d.made, gotStyle = got && genre(got.style), gotMood = got?.mood && fits(got.mood, own) ? mood(got.mood) : null;
  const kn = (x: typeof k) => `${pretty(tonicName(x))} ${SCALES.find((y) => y.id === x.scale)!.name.replace(/ \(.*/, '').toLowerCase()}`;
  // One line of advice at a time, in a space that is always there, so the panel never shifts.
  const note = g.append && bpm !== null && bpm !== d.bpm ? `This changes the whole song from ${d.bpm} to ${bpm} BPM.` : newKey && (g.append || !(g.chords && g.melody && g.bass && g.arp)) ? `Anything you keep moves to ${kn(k)} too.` : !fresh && (g.mood === 'any' || !gr) ? `${g.append ? 'Adding to a song' : 'Keeping your chords'}, so “Any” leaves key and tempo alone.` : m && !fits(m.id, k) ? `${kn(k)} isn’t a typical ${m.name.toLowerCase()} key.` : 'Press again for another. Undo brings back the one before.';
  const box = (id: 'chords' | 'melody' | 'bass' | 'arp' | 'drums' | 'play', n: string) => <label className="chk"><input id={'g-' + id} type="checkbox" checked={g[id]} onChange={(e) => up({ [id]: e.target.checked })} />{n}</label>;
  return <div className={'rnd' + (panel ? ' big-r' : '')}><b className="in"><small>New idea in</small><span title={anyKey ? undefined : kn(k)}>{anyKey ? 'Any key' : kn(k)}</span></b>
    <div className="keys2"><button type="button" className="btn" title={m ? `Try a different ${m.name.toLowerCase()} key` : 'Pick a different home note in the same scale'} onClick={() => up(m ? { key: moodKey(m.id, k) } : { mood: 'keep', key: { tonic: (k.tonic + 1 + Math.floor(Math.random() * 11)) % 12, scale: k.scale } })}>Another key</button><button type="button" className="btn" disabled={!newKey && !anyKey} title={`Keep ${kn(own)}, the key your song is in now`} onClick={() => up({ key: null, ...(m ? {} : { mood: 'keep' }) })}>Keep current</button></div>
    <label className="len"><span>Style</span><select id="g-style" value={gr ? g.style : 'any'} onChange={(e) => { const x = genre(e.target.value); up({ style: e.target.value, bpm: x?.bpm ?? null, arp: x ? !!x.arp : true, drums: x ? !!x.drums : true }); }}><option value="any">Any (surprise me)</option>{GENRES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label className="len"><span>Mood</span><select id="g-mood" value={g.mood ?? 'any'} onChange={(e) => up({ mood: e.target.value, key: moodKey(e.target.value, k) })}><option value="any">Any (surprise me)</option><option value="keep">Keep the key I have</option>{MOODS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <div className="len"><span>Tempo</span>{bpm === null ? <><span className="auto">Automatic</span><button type="button" className="btn" onClick={() => up({ bpm: d.bpm })}>Set my own</button></> : <><NumField id="g-bpm" label="Tempo for this idea in beats per minute" value={bpm} min={30} max={300} onSet={(n) => up({ bpm: n })} /><span>BPM</span>
      {gr && bpm !== gr.bpm && <button type="button" className="btn" onClick={() => up({ bpm: gr.bpm })}>Use {gr.bpm}</button>}{gr && bpm === gr.bpm && bpm !== d.bpm && <button type="button" className="btn" onClick={() => up({ bpm: d.bpm })}>Keep {d.bpm}</button>}{!gr && g.bpm != null && <button type="button" className="btn" onClick={() => up({ bpm: null })}>Auto</button>}</>}</div>
    <small className={'hint' + (gr && bpm !== null && (bpm < gr.range[0] || bpm > gr.range[1]) ? ' off' : '')}>{!gr ? (bpm === null ? 'Changes to suit each style' : 'Used for every style') : `${bpm! < gr.range[0] ? 'Slow for this style. ' : bpm! > gr.range[1] ? 'Fast for this style. ' : ''}Usually ${gr.range[0]}–${gr.range[1]}`}</small>
    <div className="len"><span>Length</span><NumField id="g-bars" label="Length in bars" value={g.bars} min={1} max={64} onSet={(n) => up({ bars: Math.round(n) })} /><span>bars</span></div>
    <div className="seg">{[1, 2, 4, 8, 16].map((n) => <button key={n} type="button" aria-label={`${n} bars`} aria-pressed={g.bars === n} onClick={() => up({ bars: n })}>{n}</button>)}</div>
    <div className="two">{box('chords', 'Chords')}{box('melody', 'Melody')}{box('bass', 'Bass')}{box('drums', 'Drums')}{box('arp', 'Arp or stabs')}</div>
    <select id="g-where" aria-label="Where to put it" value={g.append ? 'end' : 'all'} onChange={(e) => up({ append: e.target.value === 'end' })}><option value="all">Replace the ticked parts</option><option value="end">Add to the end of the song</option></select>
    {box('play', 'Play it on repeat')}<label className="chk" title="Gives the ticked parts the style’s instruments the first time you use it"><input id="g-sounds" type="checkbox" checked={g.sounds !== false} onChange={(e) => up({ sounds: e.target.checked })} />Use {gr ? gr.name.toLowerCase() : 'the style’s'} sounds</label>
    <div className="foot">
    <div className="got" role="status" key={gotStyle ? gotStyle.id + gotMood?.id + d.tonic + d.scale : ''}><small>You got</small><b>{gotStyle ? gotStyle.name : 'Nothing yet'}</b><span>{gotStyle ? `${gotMood ? gotMood.name + ', ' : ''}${d.bpm} BPM` : 'Press Generate and see'}</span><span>{gotStyle ? kn(own) : 'what comes out'}</span>
      <div><button type="button" className="btn" disabled={!gotStyle || !!gr} onClick={() => gotStyle && up({ style: gotStyle.id, bpm: d.bpm })}>Keep style</button><button type="button" className="btn" disabled={!gotStyle || g.mood !== 'any'} onClick={() => up({ mood: 'keep', key: null })}>Keep key</button></div></div>
    <button type="button" className="btn hot gen" onClick={(e) => { const x = e.currentTarget.querySelector('.ic'); x?.classList.remove('tumble'); void (x as SVGElement | null)?.getBoundingClientRect(); x?.classList.add('tumble'); randomIdea(); }}><Icon n="dice" />Generate</button>
      <small className="note2">{note}</small></div></div>;
}
export function Volume() { const s = useS(); return <label className="vol" title="Overall volume"><span>Volume</span><input id="master" aria-label="Overall volume" type="range" min={0} max={1} step={0.01} value={s.master} onChange={(e) => s.set({ master: +e.target.value })} /></label>; }
export function Toolbar({ openProjects, openGenres, openHelp }: { openProjects: () => void; openGenres: () => void; openHelp: () => void }) {
  const s = useS(), d = s.doc, [name, setName] = useState<string | null>(null);
  const rename = () => { if (name !== null && name.trim() && name !== d.name) s.edit((x) => ({ ...x, name: name.trim().slice(0, 80) })); setName(null); };
  const simple = s.view === 'simple', other = s.theme === 'purple' ? 'blue' : 'purple';
  return <header className={'bar' + (simple ? ' sb' : '')}>
    <div className="grp brand"><Mascot /><b title="Shape your sound.">ChordKiln</b></div>
    <div className="grp"><input id="project-name" className="name" aria-label="Project name" title="Project name" value={name ?? d.name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <button className="btn" type="button" onClick={openProjects}>Projects</button>{!simple && <button className="btn" type="button" title="Start from a genre" onClick={openGenres}>Genres</button>}
      <span className={'saved ' + s.saved} role="status">{s.saved === 'off' ? 'Not saved' : <i title={s.saved === 'saved' ? 'Saved in this browser' : 'Saving'} className={s.saved} aria-label={s.saved === 'saved' ? 'Saved' : 'Saving'} role="img">{s.saved === 'saved' ? '✓' : '…'}</i>}</span></div>
    <div className="grp"><IBtn n="undo" label="Undo (Ctrl+Z)" disabled={!s.past.length} onClick={s.undo} /><IBtn n="redo" label="Redo (Ctrl+Y)" disabled={!s.future.length} onClick={s.redo} /></div>
    <div className="grp play"><IBtn n="stop" label="Stop and return to start" onClick={stop} /><IBtn n={s.playing ? 'pause' : 'play'} label={s.playing ? 'Pause (Space)' : 'Play (Space)'} on={s.playing} onClick={togglePlay} /><IBtn n="loop" label="Loop the marked bars. Drag along the timeline ruler to mark them." on={d.loop.on} onClick={toggleLoop} />{!simple && <IBtn n="metro" label="Metronome" on={s.metro} onClick={() => s.set({ metro: !s.metro })} />}<Position /></div>
    {!simple && <div className="grp"><Menu cls="rand" label={<><Icon n="dice" />Random</>}>{() => <Random />}</Menu></div>}
    <div className="grp"><select id="key" aria-label="Key" title="Key" value={d.tonic} onChange={(e) => s.edit((x) => setKey(x, { tonic: +e.target.value, scale: x.scale }, s.moveKey))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{pretty(tonicName({ tonic: i, scale: d.scale }))}</option>)}</select>
      <select id="scale" aria-label="Scale" title="Scale" value={d.scale} onChange={(e) => s.edit((x) => setKey(x, { tonic: x.tonic, scale: e.target.value }, false))}><optgroup label="Common">{SCALES.slice(0, 2).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup><optgroup label="More scales">{SCALES.slice(2).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup></select></div>
    <div className="grp"><NumField id="bpm" label="Tempo in beats per minute" value={d.bpm} min={30} max={300} onSet={(n) => s.edit((x) => ({ ...x, bpm: n }))} /><small>BPM</small>
      {!simple && <select id="meter" aria-label="Time signature" title="Time signature" value={`${d.num}/${d.den}`} onChange={(e) => { const [num, den] = e.target.value.split('/').map(Number); s.edit((x) => ({ ...x, num, den })); }}>{[...new Set(['2/4', '3/4', '4/4', '5/4', '6/4', '7/4', '5/8', '6/8', '7/8', '9/8', '12/8', `${d.num}/${d.den}`])].map((m) => <option key={m}>{m}</option>)}</select>}</div>
    <div className="grp end">{simple && <Volume />}
      <Menu label="Export" cls="toright">{(close) => { const go = (f: () => unknown) => () => { f(); close(); }; return <>
        <button onClick={go(() => exportFile('midi'))}><b>All tracks, MIDI</b><small>One file, each instrument on its own track</small></button>
        {d.tracks.map((t) => <button key={t.id} disabled={!trackNotes(d, t).length} onClick={go(() => exportFile('midi', [t.id], t.name))}><i style={{ background: t.color }} />{t.name} only, MIDI</button>)}
        <button onClick={go(() => { void saveNow(); return exportFile('project'); })}><b>Project file</b><small>Everything, to back up or open on another computer</small></button></>; }}</Menu>
      <button type="button" className="btn view" title={simple ? 'Show every track, tool and setting' : 'Show just ideas, chords and notes'} onClick={() => s.set({ view: simple ? 'detailed' : 'simple', focus: 'clips', notes: new Set() })}>{simple ? 'Detailed view' : 'Simple view'}</button>{!simple && <><IBtn n="left" label="Show or hide the chord panel" on={s.left} onClick={() => s.set({ left: !s.left })} /><IBtn n="right" label="Show or hide the details panel" on={s.right} onClick={() => s.set({ right: !s.right })} /></>}<button type="button" className="swatch" title={`Switch to ${other}`} aria-label={`Switch to ${other} colors`} style={{ ['--next' as string]: other === 'blue' ? '#3f97ff' : '#9a78ff' }} onClick={() => s.set({ theme: other })}><i /></button><IBtn n="help" label="Shortcuts and tips" onClick={openHelp} /></div>
  </header>;
}
