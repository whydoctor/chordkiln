import { ReactNode, useState } from 'react';
import { addChord, deleteSelection } from '../actions';
import { Track, beatTicks, chordOf, mapClips, mapTrack } from '../model';
import { useS } from '../store';
import { analyze, chordName, chordNotes, diatonic, quality } from '../theory/chords';
import { pretty } from '../theory/scales';
import { Arrange } from './Arrange';
import { IBtn, Slider, toneClass } from './bits';
import { useChips } from './Palette';
import { Roll } from './Roll';
import { Random } from './Toolbar';

const ROLE = { melody: 'Melody', bass: 'Bass', arp: 'Arp', drums: 'Drums' };
const partName = (t: Track) => (t.kind === 'chords' ? 'Chords' : t.role ? ROLE[t.role] : t.name);

function Picker() {
  const s = useS(), d = s.doc, { key, sel, fromC, chip } = useChips(), [rich, setRich] = useState(false), p = s.picked, one = sel.length === 1 ? sel[0] : null, was = one && chordOf(one), beat = beatTicks(d);
  const size = (by: number) => one && s.edit((x) => mapClips(x, s.clips, (c) => ({ ...c, d: Math.max(beat, c.d + by) })));
  return <section className="pick" aria-label="Chord picker">
    <div className="ptop"><b>Chords in your key</b><div className="seg"><button type="button" aria-pressed={!rich} onClick={() => setRich(false)}>Basic</button><button type="button" aria-pressed={rich} onClick={() => setRich(true)}>Colorful</button></div>
      {fromC && <span className="tip"><i className="dot" /> goes well after {chordName(fromC)}</span>}
      {sel.length > 0 && <div className="acts end"><span>{sel.length > 1 ? `${sel.length} chords` : was ? chordName(was) : 'Rest'}</span>{one && <><IBtn n="minus" label="Make this chord shorter" disabled={one.d <= beat} onClick={() => size(-beat)} /><span className="tip">{+(one.d / beat).toFixed(2)} beats</span><IBtn n="plus" label="Make this chord longer" onClick={() => size(beat)} /></>}<button type="button" className="btn" onClick={() => { s.set({ focus: 'clips' }); deleteSelection(); }}>Delete</button></div>}</div>
    <div className="cols">{diatonic(key).map((r) => { const l = r.chords.filter((c) => c.q !== '5' && (rich ? ['ninth', 'sus', 'added'] : ['triad', 'seventh']).includes(quality(c.q).group)), show = l.length ? l : r.chords.slice(0, 2); return show.length ? <div className="chips" key={r.degree}>{show.map(chip)}</div> : null; })}</div>
    <div className="pbot">{p ? <><b className={toneClass(p)}>{chordName(p)}</b><span className="tip">{chordNotes(p).map(pretty).join(' ')}{analyze(p, key).inKey ? '' : ', outside your key'}</span>
      <button type="button" className="btn hot" onClick={() => addChord(p)}>{one && was ? `Add after ${chordName(was)}` : 'Add to the end'}</button>{one && <button type="button" className="btn" onClick={() => addChord(p, d.clips.indexOf(one), true)}>Replace {was ? chordName(was) : 'the rest'}</button>}</> : <span className="tip">Click a chord to hear it. Then add it, or select one of yours above to replace it.</span>}</div>
  </section>;
}
function Parts() {
  const s = useS(), d = s.doc, cur = d.tracks.find((t) => t.id === s.track) ?? d.tracks[0];
  return <div className="parts"><div className="ptabs" role="tablist" aria-label="Part to edit">{d.tracks.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === cur.id} style={{ ['--c' as string]: t.color }} title={t.name} className={t.mute ? 'mut' : ''} onClick={() => s.set({ track: t.id, notes: new Set(), focus: t.kind === 'chords' ? 'clips' : 'roll' })}>{partName(t)}</button>)}</div>
    <div className="pmix"><button type="button" className="btn" aria-pressed={cur.mute} onClick={() => s.edit((x) => mapTrack(x, cur.id, (t) => ({ ...t, mute: !t.mute })))}>{cur.mute ? 'Unmute' : 'Mute'}</button><Slider key={cur.id} cls="pv" label={`${partName(cur)} volume`} value={cur.vol} min={-40} max={6} step={0.5} fmt={(n) => Math.round(n) + ' dB'} apply={(x, n) => mapTrack(x, cur.id, (t) => ({ ...t, vol: n }))} /></div></div>;
}
/** The default view: generate an idea, adjust its chords, edit its notes. */
export function Simple({ bar, children }: { bar: ReactNode; children: ReactNode }) {
  const [pane, setPane] = useState<'idea' | 'chords' | 'notes'>('idea');
  return <div className={`simple s-${pane}`}>{bar}<aside className="maker" aria-label="New idea"><Random panel /></aside><Arrange simple /><Picker /><div className="ed"><Parts /><Roll simple /></div>
    <nav className="panes" aria-label="Panels">{([['idea', 'New idea'], ['chords', 'Chords'], ['notes', 'Notes']] as const).map(([id, n]) => <button key={id} type="button" aria-pressed={pane === id} onClick={() => setPane(id)}>{n}</button>)}</nav>{children}</div>;
}
