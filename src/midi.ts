import { Doc, PPQ, trackNotes } from './model';

const vlq = (n: number) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (s: string) => [...new TextEncoder().encode(s)];
type Ev = { t: number; o: number; b: number[] };
function chunk(evs: Ev[]): number[] {
  // At the same tick, note-offs go before note-ons so repeated notes never swallow each other.
  evs.sort((a, b) => a.t - b.t || a.o - b.o);
  let at = 0; const body: number[] = [];
  for (const e of evs) { body.push(...vlq(e.t - at)); for (const x of e.b) body.push(x); at = e.t; }
  body.push(0, 0xff, 0x2f, 0);
  return [...text('MTrk'), ...u32(body.length), ...body];
}
/** Standard MIDI file, type 1: a tempo track, then one track per instrument. */
export function toMidi(d: Doc, only?: string[]): Uint8Array {
  const tracks = d.tracks.filter((t) => (only ? only.includes(t.id) : trackNotes(d, t).length > 0));
  const us = Math.round(60000000 / d.bpm), name = (s: string) => { const b = text(s); return [0xff, 3, ...vlq(b.length), ...b]; };
  const head: Ev[] = [
    { t: 0, o: 0, b: name(d.name) },
    { t: 0, o: 0, b: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
    { t: 0, o: 0, b: [0xff, 0x58, 4, d.num, Math.log2(d.den), 24, 8] },
  ];
  const chunks = [chunk(head)];
  for (const t of tracks) {
    const ch = (t.ch - 1) & 15, evs: Ev[] = [{ t: 0, o: 0, b: name(t.name) }];
    const notes = [...trackNotes(d, t)].sort((a, b) => a.t - b.t || b.d - a.d);
    const open = new Map<number, Ev>();
    for (const n of notes) {
      const s = Math.round(n.t), prev = open.get(n.p);
      if (prev && prev.t > s) { if (notes.some((m) => m !== n && m.p === n.p && Math.round(m.t) === s && m.d >= n.d && notes.indexOf(m) < notes.indexOf(n))) continue; prev.t = s; } // overlapping repeats: end the first where the next begins
      const off: Ev = { t: s + Math.max(1, Math.round(n.d)), o: 1, b: [0x80 | ch, n.p, 0] };
      evs.push({ t: s, o: 2, b: [0x90 | ch, n.p, Math.max(1, Math.min(127, Math.round(n.v * 127)))] }, off);
      open.set(n.p, off);
    }
    chunks.push(chunk(evs));
  }
  return new Uint8Array([...text('MThd'), 0, 0, 0, 6, 0, 1, 0, chunks.length, PPQ >> 8, PPQ & 255, ...chunks.flat()]);
}
