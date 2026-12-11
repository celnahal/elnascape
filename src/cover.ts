// Whether something of the page lies over the scape where a mouse is: pure (no DOM), so that it is
// tested on its own. Internal: the live scape uses it, and it is not one of the package's entry points.
//
// A mouse points by where it is, from anywhere within the triangle's reach (pick.ts), and not by what
// it is on. So what it is on is asked here: a panel, a menu, a bar stuck to the top of the window or a
// dialog that lies over the scape takes the mouse, and the scape points at nothing, since a reader
// points at what they see.
//
// The scape gives what the mouse is on, innermost first: the element under it, then each element that
// one is inside, as far as the first that the scape's stage is inside too (and without it). Those
// last hold the stage, so they lie under it and are never given; the ones given are apart from it.
//   - Inside the canvas's box, any element given lies over the scape: with nothing over it, the mouse
//     would be on the canvas, and nothing would be given.
//   - Past the box (the triangle's reach goes past it at its corners and its foot), an element lies
//     over the scape if its box overlaps the canvas's, or if it is in the browser's top layer (an open
//     popover, a modal dialog and its backdrop), which is drawn over everything. Anything else is the
//     page beside the scape, and the edges reach over it as ever.

/** A box of the window, as getBoundingClientRect gives it. */
export type Rect = { left: number; top: number; right: number; bottom: number };

/** An element the mouse is on, or one that element is inside: its box, and whether it is in the top layer. */
export type Above = { box: Rect; topLayer?: boolean };

/**
 * How much two boxes must share each way, in CSS pixels, to overlap: more than a rounding, or a
 * border laid over a neighbour's.
 */
export const SLIVER = 1;

/** Whether two boxes share more than a sliver each way. Boxes that only touch don't, nor does one with no size. */
export function overlaps(a: Rect, b: Rect, sliver = SLIVER): boolean {
  return Math.min(a.right, b.right) - Math.max(a.left, b.left) > sliver && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > sliver;
}

/**
 * Whether something lies over the scape at (x, y) of the window. `canvas`: the box of the scape's
 * canvas. `on`: what the mouse is on there, innermost first, without the canvas itself and without
 * anything the stage is inside (above).
 */
export function isCovered(canvas: Rect, x: number, y: number, on: readonly Above[]): boolean {
  if (!on.length) return false;
  if (x >= canvas.left && x < canvas.right && y >= canvas.top && y < canvas.bottom) return true;
  return on.some((e) => e.topLayer === true || overlaps(e.box, canvas));
}
