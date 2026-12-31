import { useMemo, useState } from 'react';
import { PPQ, beatTicks, chordOf, keyOf } from '../model';
import { addChord, pick } from '../actions';
import { useS } from '../store';
import { Chord, Group, QUALITIES, analyze, chordName, chordNotes, diatonic, outsideKey, quality, sameChord } from '../theory/chords';
import { degreeLabel, chroma, mod12, pretty, scaleNotes, spell } from '../theory/scales';
import { suggestNext } from '../theory/suggest';
import { VOICINGS, Voicing } from '../theory/voicing';
import { nameWidth, tint } from './theme';
import { Field, IBtn, Star, chordDrag } from './bits';

type Tab = 'key' | 'ideas' | 'outside' | 'build';
const GROUPS: { id: string; name: string; g: Group[] }[] = [
  { id: 'basic', name: 'Basic', g: ['triad', 'seventh'] }, { id: 'color', name: 'Color', g: ['triad', 'ninth', 'sus', 'added'] }, { id: 'rich', name: 'Rich', g: ['seventh', 'ninth', 'extended', 'altered'] }];
export const INV = ['Root position', '1st inversion', '2nd inversion', '3rd inversion', '4th inversion', '5th inversion'];

/** The chord buttons, with a dot on good follow-ups to the selected chord. */
export function useChips() {
  const s = useS(), d = s.doc, key = useMemo(() => keyOf(d), [d.tonic, d.scale]);
  const sel = d.clips.filter((c) => s.clips.has(c.id)), from = [...sel].reverse().find((c) => c.root) ?? null, fromC = from && chordOf(from);
  const next = useMemo(() => (fromC ? suggestNext(fromC, key) : []), [fromC?.root, fromC?.q, key]);
  const idea = (c: Chord) => next.find((x) => sameChord(x.chord, c));
  const chip = (c: Chord, notes = false) => { const hint = idea(c), a = analyze(c, key); return <button key={c.root + c.q + (c.bass ?? '')} type="button" {...chordDrag(c)} style={{ ...tint(c, d.tonic), ...(notes ? nameWidth(chordName(c), chordNotes(c).map(pretty).join(' ')) : {}) }} data-ch={mod12(chroma(c.root)) + c.q} className={`chip${a.inKey ? '' : ' out'}${s.picked && sameChord(s.picked, c) && (s.picked.bass ?? null) === (c.bass ?? null) ? ' sel' : ''}`} onClick={() => pick(c)} onDoubleClick={() => addChord(c)} onKeyDown={(e) => { if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); addChord(c); } }} title={`${chordNotes(c).map(pretty).join(' ')}. ${a.roman}${hint ? '. Good next chord: ' + hint.reasons[0] : ''}`}>{chordName(c)}{notes && <small>{chordNotes(c).map(pretty).join(' ')}</small>}{hint && <Star label="good next chord" />}</button>; };
  return { key, sel, fromC, next, chip };
}
export function Palette() {
  const s = useS(), d = s.doc, { key, sel, fromC, next, chip } = useChips();
  const [tab, setTab] = useState<Tab>('key'), [grp, setGrp] = useState('basic'), [root, setRoot] = useState(0), [q, setQ] = useState('maj'), [bass, setBass] = useState(-1);
  const g = GROUPS.find((x) => x.id === grp)!, p = s.picked, pa = p && analyze(p, key);
  const custom: Chord = { root: spell(root + d.tonic, key), q, bass: bass < 0 ? null : spell(bass + d.tonic, key) };
  return <aside className="left panel" aria-label="Chords">
    <div className="scale" aria-label="Scale notes">{scaleNotes(key).map((n) => <span key={n}><b>{pretty(n)}</b><small>{degreeLabel(chroma(n), key)}</small></span>)}</div>
    <div className="tabs" role="tablist">{([['key', 'In key'], ['ideas', 'Next'], ['outside', 'Outside'], ['build', 'Build']] as [Tab, string][]).map(([id, n]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{n}</button>)}</div>
    <div className="body">
      {tab === 'key' && <>
        <div className="seg">{GROUPS.map((x) => <button key={x.id} aria-pressed={grp === x.id} onClick={() => setGrp(x.id)}>{x.name}</button>)}</div>
        {diatonic(key).map((r) => { const l = r.chords.filter((c) => g.g.includes(quality(c.q).group) && c.q !== '5'); const show = l.length ? l : r.chords.slice(0, 3); return show.length ? <div className="deg" key={r.degree}><span className="rn">{r.roman}</span><div className="chips">{show.map((c) => chip(c))}</div></div> : null; })}
        {s.tips && <p className="tip">Click to hear a chord. Double-click or drag to add it. A star marks a good next chord after the one you’ve selected.</p>}</>}
      {tab === 'ideas' && (fromC ? <><h3>After {chordName(fromC)}</h3>{next.map((x) => <div className="idea" key={x.chord.root + x.chord.q}>{chip(x.chord)}<p>{x.reasons.join('. ')}.</p><IBtn n="plus" label={`Add ${chordName(x.chord)}`} onClick={() => addChord(x.chord)} /></div>)}{s.tips && <p className="tip">These are options, not rules. If something else sounds better, use it.</p>}</> : <p className="tip">Select a chord on the timeline to see where it could go next.</p>)}
      {tab === 'outside' && outsideKey(key).map((x) => <section key={x.title}><h3>{x.title}</h3><p className="tip">{x.hint}</p><div className="chips">{x.chords.map((c) => chip(c))}</div></section>)}
      {tab === 'build' && <>
        <div className="roots" role="group" aria-label="Root">{Array.from({ length: 12 }, (_, i) => <button key={i} aria-pressed={root === i} onClick={() => { setRoot(i); pick({ ...custom, root: spell(i + d.tonic, key) }); }}>{pretty(spell(i + d.tonic, key))}</button>)}</div>
        <Field label="Type"><select id="build-q" value={q} onChange={(e) => { setQ(e.target.value); pick({ ...custom, q: e.target.value }); }}>{QUALITIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Bass note"><select id="build-b" value={bass} onChange={(e) => { const b = +e.target.value; setBass(b); pick({ ...custom, bass: b < 0 ? null : spell(b + d.tonic, key) }); }}><option value={-1}>Same as root</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{pretty(spell(i + d.tonic, key))}</option>)}</select></Field>
        <div className="chips">{chip(custom)}</div></>}
    </div>
    <footer>
      {p && pa ? <div className="picked"><div><b style={tint(p, d.tonic)}>{chordName(p)}</b> <span>{pa.roman}</span><small>{chordNotes(p).map(pretty).join(' ')}</small><small>{pa.relation}</small></div>
        <div className="acts"><button className="btn hot" onClick={() => addChord(p)}>Add</button>{sel.length === 1 && <button className="btn" onClick={() => addChord(p, d.clips.indexOf(sel[0]), true)}>Replace</button>}</div></div> : <p className="tip">Pick a chord to see its notes.</p>}
      <details><summary>Settings for new chords</summary><div className="two">
        <Field label="Length"><select id="n-len" value={s.nLen} onChange={(e) => s.set({ nLen: +e.target.value })}>{[...new Set([PPQ, PPQ * 2, PPQ * 3, PPQ * 4, PPQ * 8, s.nLen])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n / beatTicks(d)} beats</option>)}</select></Field>
        <Field label="Octave"><select id="n-oct" value={s.nOct} onChange={(e) => s.set({ nOct: +e.target.value })}>{[2, 3, 4, 5, 6].map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Voicing"><select id="n-voi" value={s.nVoicing} onChange={(e) => s.set({ nVoicing: e.target.value as Voicing })}>{VOICINGS.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Inversion"><select id="n-inv" value={s.nInv ?? -1} onChange={(e) => s.set({ nInv: +e.target.value < 0 ? null : +e.target.value })}><option value={-1}>Automatic</option>{INV.slice(0, 4).map((n, i) => <option key={n} value={i}>{n}</option>)}</select></Field>
        <label className="slider wide"><span>Velocity</span><input id="n-vel" type="range" min={0.1} max={1} step={0.01} value={s.nVel} onChange={(e) => s.set({ nVel: +e.target.value })} /><output>{Math.round(s.nVel * 127)}</output></label>
        <button className="btn wide" onClick={() => addChord(null)}>Add a rest</button></div></details>
    </footer>
  </aside>;
}
