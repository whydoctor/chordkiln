/**
 * Keeps the view on the playhead without fighting the person. While they hold a click, a touch or the scrollbar,
 * the view is theirs; it goes back to following when they let go. Wheel scrolling counts as held until it pauses.
 */
export function follower(el: HTMLElement) {
  let held = false, until = 0;
  const free = (ms: number) => { until = Math.max(until, performance.now() + ms); };
  const down = () => { held = true; }, up = () => { if (held) { held = false; free(120); } };
  const pointerUp = (e: PointerEvent) => { if (e.pointerType !== 'touch') up(); }; // a touch that starts scrolling is reported as cancelled while the finger is still down
  const touchEnd = (e: TouchEvent) => { if (!e.touches.length) up(); };
  // Browsers don't report letting go of a scrollbar, but the next mouse move shows no button pressed, and scrolling is announced as finished.
  const move = (e: MouseEvent) => { if (held && !e.buttons) up(); }, wheel = () => free(1200);
  el.addEventListener('mousedown', down, true); el.addEventListener('touchstart', down, { passive: true, capture: true }); el.addEventListener('scrollend', up); el.addEventListener('wheel', wheel, { passive: true });
  addEventListener('pointerup', pointerUp, true); addEventListener('touchend', touchEnd, true); addEventListener('touchcancel', touchEnd, true); addEventListener('mousemove', move, true);
  return {
    /** Scrolls to the playhead if it has left the view and nobody is holding the view. */
    keep(x: number, width: number, lead: number) { if (held || performance.now() < until) return; if (x > el.scrollLeft + width - 30 || x < el.scrollLeft) el.scrollLeft = Math.max(0, x - lead); },
    stop() { el.removeEventListener('mousedown', down, true); el.removeEventListener('touchstart', down, true); el.removeEventListener('scrollend', up); el.removeEventListener('wheel', wheel); removeEventListener('pointerup', pointerUp, true); removeEventListener('touchend', touchEnd, true); removeEventListener('touchcancel', touchEnd, true); removeEventListener('mousemove', move, true); },
  };
}
