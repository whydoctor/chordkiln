import { DEFAULTS, Params } from '../presets';
import { COLORS, Clip, PPQ, Track, beatTicks, chordOf, keyOf, mapClips, mapTrack, splitClip, transposeClips, uid, voicings } from '../model';
import { auditionClip, copy, deleteSelection, duplicate, loopSelection } from '../actions';
import { useS } from '../store';
import { QUALITIES, analyze, chordName, chordNotes, explain, quality } from '../theory/chords';
import { chroma, ivLabel, pretty, spell } from '../theory/scales';
import { VOICINGS, Voicing } from '../theory/voicing';
import { Field, IBtn, Slider } from './bits';
import { tint } from './theme';
import { INV } from './Palette';
import { Volume } from './Toolbar';

function ChordTab() {
  const s = useS(), d = s.doc, key = keyOf(d), sel = d.clips.filter((c) => s.clips.has(c.id)), beat = beatTicks(d);
  if (!sel.length) return <><p className="tip">Select a chord on the timeline to change it.</p><Lead /></>;
  const one = sel[0], ch = chordOf(one), i = d.clips.indexOf(one), vo = voicings(d)[i], a = ch && analyze(ch, key, vo.inversion), ids = s.clips;
  const upd = (f: (c: Clip) => Clip) => { s.edit((x) => mapClips(x, ids, f)); auditionClip(one.id); };
  const lens = [...new Set([PPQ / 2, PPQ, PPQ * 1.5, PPQ * 2, PPQ * 3, PPQ * 4, PPQ * 6, PPQ * 8, PPQ * 16, one.d])].sort((x, y) => x - y);
  return <>
    {sel.length > 1 ? <h2 className="big">{sel.length} chords</h2> : ch && a ? <div className="sum"><h2 className="big" style={tint(ch, d.tonic)}>{chordName(ch)}</h2><p>{a.roman}{a.func ? `, ${a.func.toLowerCase()}` : ''}. {a.relation}.</p>
      <div className="ivs">{chordNotes(ch).map((n, k) => <span key={k}><b>{pretty(n)}</b><small>{ivLabel(quality(ch.q).ivs[k])}</small></span>)}</div>
      {s.tips && explain(ch, key).map((x) => <p className="tip" key={x}>{x}</p>)}</div> : <h2 className="big">Rest</h2>}
    {ch && <><div className="two">
      {sel.length === 1 && <Field label="Root"><select id="i-root" value={chroma(ch.root)} onChange={(e) => upd((c) => ({ ...c, root: spell(+e.target.value, key), custom: null }))}>{Array.from({ length: 12 }, (_, k) => <option key={k} value={k}>{pretty(spell(k, key))}</option>)}</select></Field>}
      <Field label="Type"><select id="i-q" value={ch.q} onChange={(e) => upd((c) => ({ ...c, q: e.target.value, custom: null }))}>{QUALITIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label="Bass note"><select id="i-bass" value={ch.bass ? chroma(ch.bass) : -1} onChange={(e) => upd((c) => ({ ...c, bass: +e.target.value < 0 ? null : spell(+e.target.value, key), custom: null }))}><option value={-1}>Same as root</option>{Array.from({ length: 12 }, (_, k) => <option key={k} value={k}>{pretty(spell(k, key))}</option>)}</select></Field>
      <Field label="Inversion"><select id="i-inv" value={one.inv ?? -1} onChange={(e) => upd((c) => ({ ...c, inv: +e.target.value < 0 ? null : +e.target.value, custom: null }))}><option value={-1}>Automatic</option>{INV.slice(0, quality(ch.q).ivs.length).map((n, k) => <option key={n} value={k}>{n}</option>)}</select></Field>
      <Field label="Voicing"><select id="i-voi" value={one.voicing} onChange={(e) => upd((c) => ({ ...c, voicing: e.target.value as Voicing, custom: null }))}>{VOICINGS.map((v) => <option key={v.id} value={v.id} title={v.hint}>{v.name}</option>)}</select></Field>
      <Field label="Octave"><select id="i-oct" value={one.oct} onChange={(e) => upd((c) => ({ ...c, oct: +e.target.value, custom: null }))}>{[2, 3, 4, 5, 6].map((o) => <option key={o}>{o}</option>)}</select></Field></div>
      {one.custom && <p className="note">You edited these notes by hand. <button className="link" onClick={() => upd((c) => ({ ...c, custom: null }))}>Reset voicing</button></p>}
      <Slider label="Velocity" value={one.v} min={0.05} max={1} fmt={(n) => String(Math.round(n * 127))} apply={(x, n) => mapClips(x, ids, (c) => ({ ...c, v: n }))} /></>}
    <Field label="Length"><select id="i-len" value={one.d} onChange={(e) => s.edit((x) => mapClips(x, ids, (c) => ({ ...c, d: +e.target.value })))}>{lens.map((n) => <option key={n} value={n}>{+(n / beat).toFixed(2)} {n === beat ? 'beat' : 'beats'}</option>)}</select></Field>
    <div className="acts wrap">{ch && <><button className="btn" onClick={() => { s.edit((x) => transposeClips(x, ids, -1)); auditionClip(one.id); }}>Down ½ step</button><button className="btn" onClick={() => { s.edit((x) => transposeClips(x, ids, 1)); auditionClip(one.id); }}>Up ½ step</button></>}
      <button className="btn" onClick={() => { s.set({ focus: 'clips' }); duplicate(); }}>Duplicate</button>{sel.length === 1 && <button className="btn" onClick={() => s.edit((x) => splitClip(x, one.id))}>Split</button>}<button className="btn" onClick={() => { s.set({ focus: 'clips' }); copy(); }}>Copy</button><button className="btn" onClick={loopSelection}>Loop</button><button className="btn" onClick={() => { s.set({ focus: 'clips' }); deleteSelection(); }}>Delete</button></div>
    <Lead /></>;
}
function Lead() {
  const s = useS();
  return <fieldset><legend>Whole song</legend><Volume /><label className="chk" title="Automatic inversions pick the notes closest to the previous chord"><input id="smooth" type="checkbox" checked={s.doc.smooth} onChange={(e) => s.edit((d) => ({ ...d, smooth: e.target.checked }))} />Smooth voice leading</label><label className="chk" title="Adds the bass note in a steady low register"><input id="bassnote" type="checkbox" checked={s.doc.bassNote} onChange={(e) => s.edit((d) => ({ ...d, bassNote: e.target.checked }))} />Add a low bass note</label><label className="chk" title="Chords and melodies travel along when you pick a new key"><input id="movekey" type="checkbox" checked={s.moveKey} onChange={(e) => s.set({ moveKey: e.target.checked })} />Move music when the key changes</label></fieldset>;
}
const sec = (n: number) => (n < 1 ? Math.round(n * 1000) + ' ms' : n.toFixed(1) + ' s'), pct = (n: number) => Math.round(n * 100) + '%';
function TrackTab() {
  const s = useS(), d = s.doc, t = d.tracks.find((x) => x.id === s.track) ?? d.tracks[0], i = d.tracks.indexOf(t);
  const up = (f: (t: Track) => Track) => s.edit((x) => mapTrack(x, t.id, f)), P = (k: keyof Params) => (x: typeof d, n: number) => mapTrack(x, t.id, (y) => ({ ...y, params: { ...y.params, [k]: n } }));
  const p = t.params, move = (by: number) => s.edit((x) => { const l = [...x.tracks]; l.splice(i, 1); l.splice(i + by, 0, t); return { ...x, tracks: l }; });
  return <>
    <Field label="Name"><input id="t-name" key={t.id + t.name} defaultValue={t.name} maxLength={40} onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== t.name) up((x) => ({ ...x, name: n })); else e.target.value = t.name; }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></Field>
    <div className="sw" role="group" aria-label="Track color">{COLORS.map((c, k) => <button key={c} aria-label={`Color ${k + 1}`} aria-pressed={t.color === c} style={{ background: c }} onClick={() => up((x) => ({ ...x, color: c }))} />)}</div>
    <div className="two">{t.kind !== 'drums' && <Field label="Sound"><select id="t-inst" value={t.inst} onChange={(e) => { const n = e.target.value; up((x) => ({ ...x, inst: n, params: { ...DEFAULTS[n].params }, vol: DEFAULTS[n].vol })); }}>{Object.entries(DEFAULTS).filter(([k]) => k !== 'drums').map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></Field>}
      {t.kind !== 'drums' && <Field label="Waveform"><select id="t-wave" value={p.wave} onChange={(e) => up((x) => ({ ...x, params: { ...x.params, wave: e.target.value as OscillatorType } }))}><option value="sine">Sine</option><option value="triangle">Triangle</option><option value="sawtooth">Sawtooth</option><option value="square">Square</option></select></Field>}
      <Field label="MIDI channel"><select id="t-ch" value={t.ch} onChange={(e) => up((x) => ({ ...x, ch: +e.target.value }))}>{Array.from({ length: 16 }, (_, k) => <option key={k}>{k + 1}</option>)}</select></Field></div>
    <Slider label="Volume" value={t.vol} min={-40} max={6} step={0.5} fmt={(n) => n.toFixed(1) + ' dB'} apply={(x, n) => mapTrack(x, t.id, (y) => ({ ...y, vol: n }))} />
    <Slider label="Pan" value={t.pan} min={-1} max={1} fmt={(n) => (Math.abs(n) < 0.02 ? 'Center' : pct(Math.abs(n)) + (n < 0 ? ' L' : ' R'))} apply={(x, n) => mapTrack(x, t.id, (y) => ({ ...y, pan: n }))} />
    {t.kind !== 'drums' && <><Slider label="Attack" title="How long the note takes to fade in" value={p.a} min={0.002} max={3} log fmt={sec} apply={P('a')} /><Slider label="Decay" title="How long it takes to settle after the start" value={p.d} min={0.02} max={4} log fmt={sec} apply={P('d')} /><Slider label="Sustain" title="Level while the note is held" value={p.s} min={0} max={1} fmt={pct} apply={P('s')} /><Slider label="Release" title="How long it rings after the note ends" value={p.r} min={0.02} max={5} log fmt={sec} apply={P('r')} /></>}
    <Slider label="Filter" title="Lower values sound darker" value={p.cut} min={80} max={18000} log fmt={(n) => (n >= 1000 ? (n / 1000).toFixed(1) + ' kHz' : Math.round(n) + ' Hz')} apply={P('cut')} />
    {t.kind !== 'drums' && <Slider label="Resonance" title="Emphasis at the filter point" value={p.q} min={0.1} max={14} step={0.1} fmt={(n) => n.toFixed(1)} apply={P('q')} />}
    <Slider label="Reverb" value={p.rev} min={0} max={1} fmt={pct} apply={P('rev')} /><Slider label="Delay" value={p.del} min={0} max={1} fmt={pct} apply={P('del')} />
    <div className="acts wrap"><button className="btn" onClick={() => up((x) => ({ ...x, params: { ...DEFAULTS[x.inst].params }, vol: DEFAULTS[x.inst].vol, pan: 0 }))}>Reset sound</button>
      {i > 0 && <><button className="btn" onClick={() => { const n = { ...t, id: uid(), name: t.name + ' copy', notes: t.notes.map((x) => ({ ...x, id: uid() })) }; s.edit((x) => ({ ...x, tracks: [...x.tracks.slice(0, i + 1), n, ...x.tracks.slice(i + 1)] })); s.set({ track: n.id }); }}>Duplicate track</button><IBtn n="up" label="Move track up" disabled={i < 2} onClick={() => move(-1)} /><IBtn n="down" label="Move track down" disabled={i === d.tracks.length - 1} onClick={() => move(1)} /><button className="btn" onClick={() => { s.edit((x) => ({ ...x, tracks: x.tracks.filter((y) => y.id !== t.id) })); s.set({ track: d.tracks[i - 1].id, notes: new Set() }); s.say(`Deleted “${t.name}”. Undo brings it back.`); }}>Delete track</button></>}</div></>;
}
export function Inspector() {
  const s = useS();
  return <aside className="right panel" aria-label="Details"><div className="tabs" role="tablist"><button role="tab" aria-selected={s.rightTab === 'chord'} onClick={() => s.set({ rightTab: 'chord' })}>Chord</button><button role="tab" aria-selected={s.rightTab === 'track'} onClick={() => s.set({ rightTab: 'track' })}>Track</button></div><div className="body">{s.rightTab === 'chord' ? <ChordTab /> : <TrackTab />}</div></aside>;
}
