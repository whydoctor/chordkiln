import { useEffect, useRef, useState } from 'react';
import { engine } from '../engine';
import { GENRES, genre } from '../genres';
import { MOODS, fits, mood, moodKey } from '../moods';
import { barTicks, beatTicks, keyOf, setKey, trackNotes } from '../model';
import { exportFile, randomIdea, saveNow, stop, toggleLoop, togglePlay } from '../actions';
import { useS } from '../store';
import { SCALES, pretty, tonicName } from '../theory/scales';
import { IBtn, Icon, Menu, NumField } from './bits';

function Position() {
  const ref = useRef<HTMLOutputElement>(null);
  useEffect(() => { let id = 0, last = ''; const f = () => { const d = useS.getState().doc, t = engine.now(), bar = barTicks(d), s = `${Math.floor(t / bar) + 1}.${Math.floor((t % bar) / beatTicks(d)) + 1}`; if (s !== last && ref.current) ref.current.textContent = last = s; id = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(id); }, []);
  return <output className="pos" ref={ref} title="Bar and beat" aria-label="Bar and beat" />;
}
export function Random({ panel }: { panel?: boolean }) {
  const s = useS(), g = s.gen, d = s.doc, gr = genre(g.style), bpm = g.bpm ?? d.bpm, own = keyOf(d), k = g.key ?? own, newKey = k.tonic !== own.tonic || k.scale !== own.scale, m = mood(g.mood ?? 'any'), kn = (x: typeof k) => `${pretty(tonicName(x))} ${SCALES.find((y) => y.id === x.scale)!.name.replace(/ \(.*/, '').toLowerCase()}`, up = (x: Partial<typeof g>) => s.set({ gen: { ...g, ...x } });
  const box = (k: 'chords' | 'melody' | 'bass' | 'arp' | 'drums' | 'play', n: string) => <label className="chk"><input id={'g-' + k} type="checkbox" checked={g[k]} onChange={(e) => up({ [k]: e.target.checked })} />{n}</label>;
  return <div className={'rnd' + (panel ? ' big-r' : '')}><b>{panel ? 'New idea in ' : 'Random idea in '}{kn(k)}</b>
    <label className="len"><span>Style</span><select id="g-style" value={g.style} onChange={(e) => { const x = genre(e.target.value); up({ style: e.target.value, bpm: x?.bpm ?? null, ...(x ? { arp: !!x.arp, drums: !!x.drums } : {}) }); }}><option value="any">Any</option>{GENRES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label className="len"><span>Mood</span><select id="g-mood" value={g.mood ?? 'any'} onChange={(e) => up({ mood: e.target.value, key: moodKey(e.target.value, k) })}><option value="any">Any (keep key)</option>{MOODS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    {m && <div className="len two-b"><button type="button" className="btn" onClick={() => up({ key: moodKey(m.id, k) })}>Another key</button>{newKey && <button type="button" className="btn" onClick={() => up({ key: null })}>Keep {kn(own)}</button>}</div>}
    {m && !fits(m.id, k) && <small className="off">{kn(k)} isn’t a typical {m.name.toLowerCase()} key. That’s fine if you like it.</small>}
    {newKey && (g.append || !(g.chords && g.melody && g.bass && g.arp)) && <small>Anything you keep moves to {kn(k)} too.</small>}
    <div className="len"><span>Tempo</span><NumField id="g-bpm" label="Tempo for this idea in beats per minute" value={bpm} min={30} max={300} onSet={(n) => up({ bpm: n })} /><span>BPM</span>
      {gr && bpm !== gr.bpm && <button type="button" className="btn" onClick={() => up({ bpm: gr.bpm })}>Use {gr.bpm}</button>}{(!gr || bpm === gr.bpm) && bpm !== d.bpm && <button type="button" className="btn" onClick={() => up({ bpm: null })}>Keep {d.bpm}</button>}</div>
    {gr && <small className={bpm < gr.range[0] || bpm > gr.range[1] ? 'off' : ''}>{bpm < gr.range[0] ? 'Slower than usual. ' : bpm > gr.range[1] ? 'Faster than usual. ' : ''}{gr.name} is usually {gr.range[0]}–{gr.range[1]} BPM.</small>}
    {bpm !== d.bpm && <small>{g.append ? `This changes the whole song from ${d.bpm} to ${bpm} BPM.` : `Generate changes the song from ${d.bpm} to ${bpm} BPM.`}</small>}
    <div className="len"><span>Length</span><NumField id="g-bars" label="Length in bars" value={g.bars} min={1} max={64} onSet={(n) => up({ bars: Math.round(n) })} /><span>bars</span></div>
    <div className="seg">{[1, 2, 4, 8, 16].map((n) => <button key={n} type="button" aria-label={`${n} bars`} aria-pressed={g.bars === n} onClick={() => up({ bars: n })}>{n}</button>)}</div>
    <div className="two">{box('chords', 'Chords')}{box('melody', 'Melody')}{box('bass', 'Bass')}{box('drums', 'Drums')}{box('arp', 'Arp or stabs')}</div>
    <select id="g-where" aria-label="Where to put it" value={g.append ? 'end' : 'all'} onChange={(e) => up({ append: e.target.value === 'end' })}><option value="all">Replace the ticked parts</option><option value="end">Add to the end of the song</option></select>
    {box('play', 'Play it on repeat')}{gr && <label className="chk" title="Gives the ticked parts this genre’s instruments the first time you use it"><input id="g-sounds" type="checkbox" checked={g.sounds !== false} onChange={(e) => up({ sounds: e.target.checked })} />Use {gr.name.toLowerCase()} sounds</label>}
    <button type="button" className="btn hot gen" onClick={randomIdea}><Icon n="dice" />Generate</button>
    <small>Press again for another. Undo brings back the one before.</small></div>;
}
export function Volume() { const s = useS(); return <label className="vol" title="Overall volume"><span>Volume</span><input id="master" aria-label="Overall volume" type="range" min={0} max={1} step={0.01} value={s.master} onChange={(e) => s.set({ master: +e.target.value })} /></label>; }
export function Toolbar({ openProjects, openGenres, openHelp }: { openProjects: () => void; openGenres: () => void; openHelp: () => void }) {
  const s = useS(), d = s.doc, [name, setName] = useState<string | null>(null);
  const rename = () => { if (name !== null && name.trim() && name !== d.name) s.edit((x) => ({ ...x, name: name.trim().slice(0, 80) })); setName(null); };
  const simple = s.view === 'simple';
  return <header className={'bar' + (simple ? ' sb' : '')}>
    <div className="grp brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 28V15a11 11 0 0 1 22 0v13h-7V16a4 4 0 0 0-8 0v12z" /></svg><b title="Shape your sound.">ChordKiln</b></div>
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
      <button type="button" className="btn view" title={simple ? 'Show every track, tool and setting' : 'Show just ideas, chords and notes'} onClick={() => s.set({ view: simple ? 'detailed' : 'simple', focus: 'clips', notes: new Set() })}>{simple ? 'Detailed view' : 'Simple view'}</button>{!simple && <><IBtn n="left" label="Show or hide the chord panel" on={s.left} onClick={() => s.set({ left: !s.left })} /><IBtn n="right" label="Show or hide the details panel" on={s.right} onClick={() => s.set({ right: !s.right })} /></>}<IBtn n="help" label="Shortcuts and tips" onClick={openHelp} /></div>
  </header>;
}
