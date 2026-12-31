export interface Cursor { tick: number; time: number }
export interface Slice { from: number; to: number; time: number; limit: number; jumped: boolean }
/** Walks the playhead forward to `until` (audio-clock seconds), cutting cleanly at loop and song boundaries. */
export function advance(cur: Cursor, until: number, secPerTick: number, loop: { a: number; b: number } | null, end: number): { slices: Slice[]; cur: Cursor; ended: boolean } {
  const slices: Slice[] = []; let { tick, time } = cur, jumped = false;
  if (loop && loop.b <= loop.a) loop = null;
  while (time < until) {
    if (loop && tick >= loop.b) { tick = loop.a; jumped = true; }
    const limit = loop ? loop.b : end;
    if (tick >= limit) return { slices, cur: { tick, time }, ended: true };
    const to = Math.min(limit, tick + (until - time) / secPerTick);
    slices.push({ from: tick, to, time, limit, jumped }); jumped = false;
    time += (to - tick) * secPerTick; tick = to;
    if (until - time < 1e-9) break;
  }
  return { slices, cur: { tick, time }, ended: false };
}
