// The timeline's two handles: where they stand, and how an end follows the pointer that drags it.
// Pure (no DOM), so that it is tested on its own. Internal: the live scape draws and drags with it.
//
// The stretch chosen can be narrower than a handle: a year of 130 years of months is 5 pixels of 620.
// With the handles on its ends they would cover it, and each other, and every pixel of it would
// resize it, none slide it. So the handles never come nearer to each other than a gap: where the
// chosen periods are narrower, the handles step aside, as far one way as the other, and stand either
// side of them. Between the handles always slides the stretch; the handles always resize it.

/** Two places along the timeline, in CSS pixels: the ends of the periods chosen, or the middles of the two handles. */
export type Ends = { a: number; b: number };

/** The handles: how wide each is, the least room between them, and the first and last place one's middle may stand. */
export type Handles = { width: number; gap: number; lo: number; hi: number };

/**
 * The least room between the handles (CSS px), unless told otherwise: what a hand needs to take hold of
 * (the least target WCAG 2.2 asks for, 2.5.8).
 */
export const HANDLE_GAP = 24;

/** How far past its drawn side a handle still takes the pointer, a margin for fingers (CSS px). */
export const HANDLE_MARGIN = 10;

/** How fast an end catches up with the pointer dragging it, in pixels for each pixel dragged. */
const CATCH_UP = 0.25;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Where the handles stand for the periods chosen, from a to b: on their ends, or, where those are too
 * near each other, aside from them by as much either way, kept from `lo` to `hi`.
 */
export function handlesAt(a: number, b: number, h: Handles): Ends {
  const apart = clamp(h.width + h.gap, 0, Math.max(0, h.hi - h.lo));
  if (b - a >= apart) return { a, b };
  const left = clamp((a + b - apart) / 2, h.lo, h.hi - apart);
  return { a: left, b: left + apart };
}

/**
 * How far past its drawn side each handle takes the pointer toward the other: the margin, or less
 * where they are near each other, so that it never takes any of the gap.
 */
export function innerMargin(at: Ends, h: Pick<Handles, 'width' | 'gap'>): number {
  return clamp((at.b - at.a - h.width - h.gap) / 2, 0, HANDLE_MARGIN);
}

/**
 * Where the end dragged goes, for the pointer at x: `from.edge` is where the end was when the pointer
 * took hold of it at `from.x`, which may be off it (on a handle that stepped aside, or on its date).
 * So nothing jumps as a drag begins; the end then goes a little faster or slower than the pointer
 * until it is under it, and stays there.
 */
export function edgeAt(x: number, from: { x: number; edge: number }): number {
  const off = from.x - from.edge;
  return x - Math.sign(off) * Math.max(0, Math.abs(off) - Math.abs(x - from.x) * CATCH_UP);
}
