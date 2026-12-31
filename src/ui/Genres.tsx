import { useState } from 'react';
import { genreFrom, leaveGenre, startGenre, togglePlay } from '../actions';
import { GENRES } from '../genres';
import { useS } from '../store';
import { setBpm } from '../actions';
import { pretty, scaleDef, tonicName } from '../theory/scales';
import { Dialog, Icon, NumField } from './bits';

export function Genres({ close }: { close: () => void }) {
  const s = useS(), [bars, setBars] = useState(8), [on, setOn] = useState(''), back = genreFrom(), go = (id: string, n = bars) => { setOn(id); void startGenre(id, n); };
  return <Dialog title="Start from a genre" wide onClose={close}>
    <p>Click one to hear it. Click it again for a different take. It opens as a new project, so your current song stays saved.</p>
    <div className="glen"><span>Length in bars</span><div className="seg">{[4, 8, 16, 32].map((n) => <button key={n} type="button" aria-label={`${n} bars`} aria-pressed={bars === n} onClick={() => { setBars(n); if (on && back) go(on, n); }}>{n}</button>)}</div></div>
    <div className="gl">{GENRES.map((g) => <button key={g.id} type="button" aria-pressed={on === g.id} onClick={() => go(g.id)}><b>{g.name}</b><small title={`Usually ${g.range[0]}–${g.range[1]} BPM`}>{g.bpm} BPM</small><small>{g.about}</small></button>)}</div>
    {on && back && <div className="gfoot"><button className="btn hot" onClick={close}>Edit this one</button><button className="btn" onClick={() => go(on)}>Another take</button><button className="btn" onClick={togglePlay}><Icon n={s.playing ? 'pause' : 'play'} />{s.playing ? 'Pause' : 'Play'}</button><button className="btn" onClick={() => { void leaveGenre(); setOn(''); }}>Back to “{back}”</button><label className="glen" style={{ margin: 0 }}><NumField id="gen-bpm" label="Tempo in beats per minute" value={s.doc.bpm} min={30} max={300} onSet={setBpm} /><span>BPM</span></label><span className="tip" style={{ margin: 'auto 0' }}>{pretty(tonicName({ tonic: s.doc.tonic, scale: s.doc.scale }))} {scaleDef(s.doc.scale).name.replace(/ \(.*/, '').toLowerCase()}</span></div>}
  </Dialog>;
}
