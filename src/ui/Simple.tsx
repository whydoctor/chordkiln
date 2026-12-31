import { ReactNode, useState } from 'react';
import { addChord, deleteSelection } from '../actions';
import { beatTicks, chordOf, mapClips } from '../model';
import { useS } from '../store';
import { analyze, chordName, chordNotes, diatonic, quality } from '../theory/chords';
import { pretty } from '../theory/scales';
import { Arrange } from './Arrange';
import { tint } from './theme';
import { Credit, IBtn, Star } from './bits';
import { useChips } from './Palette';
import { Random } from './Toolbar';

function Picker() {
  const s = useS(), d = s.doc, { key, sel, fromC, chip } = useChips(), [rich, setRich] = useState(false), p = s.picked, one = sel.length === 1 ? sel[0] : null, was = one && chordOf(one), beat = beatTicks(d);
  const size = (by: number) => one && s.edit((x) => mapClips(x, s.clips, (c) => ({ ...c, d: Math.max(beat, c.d + by) })));
  return <section className="pick" aria-label="Chord picker">
    <div className="ptop"><b>Chords in your key</b><div className="seg"><button type="button" aria-pressed={!rich} onClick={() => setRich(false)}>Basic</button><button type="button" aria-pressed={rich} onClick={() => setRich(true)}>Colorful</button></div>
      {fromC && <span className="tip"><Star /> goes well after {chordName(fromC)}</span>}
      {sel.length > 0 ? <div className="acts end"><span>{sel.length > 1 ? `${sel.length} chords` : was ? chordName(was) : 'Rest'}</span>{one && <><IBtn n="minus" label="Make this chord shorter" disabled={one.d <= beat} onClick={() => size(-beat)} /><span className="tip">{+(one.d / beat).toFixed(2)} beats</span><IBtn n="plus" label="Make this chord longer" onClick={() => size(beat)} /></>}<button type="button" className="btn" onClick={() => { s.set({ focus: 'clips' }); deleteSelection(); }}>Delete</button></div> : <span className="tip end">{d.clips.length ? 'Select a chord in your song to change it' : 'The chords you add show up above'}</span>}</div>
    <div className="pbot">{p ? <><b style={tint(p, d.tonic)}>{chordName(p)}</b><span className="tip">{chordNotes(p).map(pretty).join(' ')}{analyze(p, key).inKey ? '' : ', outside your key'}</span>
      <button type="button" className="btn hot" onClick={() => addChord(p)}>{one && was ? `Add after ${chordName(was)}` : 'Add to the end'}</button>{one && <button type="button" className="btn" onClick={() => addChord(p, d.clips.indexOf(one), true)}>Replace {was ? chordName(was) : 'the rest'}</button>}</> : <span className="tip">Click a chord to hear it, then add it to your song. To edit single notes, open Detailed view.</span>}</div>
    <div className="cols">{diatonic(key).map((r) => { const l = r.chords.filter((c) => c.q !== '5' && (rich ? ['ninth', 'sus', 'added'] : ['triad', 'seventh']).includes(quality(c.q).group)), show = l.length ? l : r.chords.slice(0, 2); return show.length ? <div className="chips" key={r.degree}>{show.map((c) => chip(c, true))}</div> : null; })}</div>
    <Credit />
  </section>;
}
/** The default view: generate an idea, change its chords, balance its parts. Notes are edited in the detailed view. */
export function Simple({ bar, children }: { bar: ReactNode; children: ReactNode }) {
  const [pane, setPane] = useState<'idea' | 'chords' | 'mix'>('idea');
  return <div className={`simple s-${pane}`}>{bar}<aside className="maker" aria-label="New idea"><Random panel /></aside><Arrange simple /><Picker />
    <nav className="panes" aria-label="Panels">{([['idea', 'New idea'], ['chords', 'Chords'], ['mix', 'Parts']] as const).map(([id, n]) => <button key={id} type="button" aria-pressed={pane === id} onClick={() => setPane(id)}>{n}</button>)}</nav>{children}</div>;
}
