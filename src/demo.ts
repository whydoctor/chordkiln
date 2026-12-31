import { Doc, NoteEv, PPQ, emptyDoc, newClip, newTrack, uid } from './model';
/** An original eight-bar sketch in D minor, opened from Projects. */
export function demoDoc(): Doc {
  const d = emptyDoc('Demo sketch'), B = PPQ * 4, S = PPQ / 4;
  d.tonic = 2; d.scale = 'minor'; d.bpm = 96;
  d.clips = ([['D', 'm9'], ['Bb', 'maj7'], ['F', 'add9'], ['C', '6'], ['G', 'm7'], ['D', 'min'], ['Bb', 'maj7'], ['A', '7']] as const).map(([root, q]) => newClip({ root, q }, B));
  const N = (l: number[][]): NoteEv[] => l.map(([bar, step, len, p, v]) => ({ id: uid(), p, t: bar * B + step * S, d: len * S, v: (v ?? 80) / 100 }));
  const lead = N([[0, 0, 6, 69], [0, 6, 2, 72], [0, 8, 6, 76], [1, 0, 4, 74], [1, 4, 4, 77, 70], [1, 10, 4, 69], [2, 0, 6, 72], [2, 6, 2, 69], [2, 8, 7, 67, 72], [3, 0, 4, 64], [3, 4, 4, 67], [3, 8, 6, 72], [4, 0, 6, 70], [4, 6, 2, 74], [4, 8, 6, 77, 88], [5, 0, 8, 76, 84], [5, 8, 6, 74], [6, 0, 4, 74], [6, 4, 4, 70, 70], [6, 8, 6, 69], [7, 0, 6, 67], [7, 6, 2, 69, 70], [7, 8, 8, 73, 86]]);
  const roots = [38, 34, 41, 36, 43, 38, 34, 33];
  const bass = N(roots.flatMap((p, b) => [[b, 0, 5, p, 88], [b, 6, 2, p, 66], [b, 8, 4, p, 80], [b, 14, 2, p + 7, 64]]));
  const drums = N(roots.flatMap((_, b) => [[b, 0, 1, 36, 92], [b, 7, 1, 36, 68], [b, 10, 1, 36, 82], [b, 4, 1, 38, 84], [b, 12, 1, 38, 86], ...[0, 2, 4, 6, 8, 10, 12].map((s) => [b, s, 1, 42, s % 4 ? 42 : 60]), [b, 14, 1, 46, 48]]));
  d.tracks[0].inst = 'epiano'; d.tracks[0] = { ...newTrack('epiano', 'Chords', 0), kind: 'chords' };
  d.tracks[1] = newTrack('lead', 'Lead', 1, lead); d.tracks[1].vol = -14;
  d.tracks[2] = newTrack('bass', 'Bass', 2, bass);
  d.tracks.push(newTrack('drums', 'Drums', 3, drums));
  return d;
}
const bare = (d: Doc) => JSON.stringify([d.name, d.bpm, d.tonic, d.scale, d.clips.map((c) => [c.root, c.q, c.d]), d.tracks.map((t) => t.notes.map((n) => [n.p, n.t, n.d]))]);
export const untouchedDemo = (d: Doc) => bare(d) === bare(demoDoc());
