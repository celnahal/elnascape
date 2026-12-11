// Which stretch a point picks: the geometry of pointing at the triangle, pure (no DOM), so that it is
// tested on its own. Internal: the live scape uses it, and it is not one of the package's entry points.
//
// Inside the triangle, a point picks the stretch under it. Just outside, within `reach` pixels, it
// picks the nearest stretch on the triangle's edge, so that a pointer run along an edge stays on it:
// over the top, the single period under the point; beside a side, the stretch on that side at the
// point's height; under the foot, the periods shown. And the stretch already pointed at keeps the
// point until it is `hold` pixels past its border, so that a hand's tremor doesn't flick between two.
//
// Where the rows are cut at a depth (`rows`), the last row shown is the foot: under it (and in the
// notches of the diamonds' or hexagons' zigzag), a point picks that row's stretch over it.

import { HEX_SLANT, hexagonAt, type Shape } from './core.ts';

/** A stretch: its first period y and its length less one, k. */
export type PickCell = { y: number; k: number };

/** Where the triangle is drawn, in the stage's pixels, and the periods in it. */
export type PickFrame = {
  /** The left end of the top edge of the view's periods, and the top edge's height. */
  x0: number;
  top: number;
  /** A period's width and a row's height. */
  cw: number;
  ch: number;
  /** The first period of the view (the camera's left end: the periods shown, at rest). */
  va: number;
  /** The periods shown, first and last (inclusive). */
  a: number;
  b: number;
  shape: Shape;
  /** The rows shown, from the top: fewer than the periods shown where the rows are cut at a depth. Default all. */
  rows?: number;
};

/**
 * The stretch a point (px, py) of the stage picks, or null: the one under it, or within `reach` of the
 * triangle the nearest on its edge; `held`, the stretch pointed at so far, keeps it while the point is
 * within `hold` pixels past its border (at most nearly half a cell).
 */
export function pickCell(f: PickFrame, px: number, py: number, held: PickCell | null, reach: number, hold: number): PickCell | null {
  const { x0, top, cw, ch, va, a, b, shape } = f;
  const diamonds = shape === 'diamonds';
  const hexagons = shape === 'hexagons';
  const T = HEX_SLANT;
  if (!(cw > 0 && ch > 0) || !(b >= a)) return null;
  const span = b - a;
  const rows = Math.max(1, Math.min(span + 1, Math.floor(f.rows ?? Infinity)));
  // The point brought into the triangle: up or down into its rows, then along its row. Diamonds' sides
  // are straight; bricks' are in steps, a row at a time; hexagons', a row's upright side then its
  // lower slant.
  const bottom = top + rows * ch;
  const qy = Math.min(Math.max(py, top), bottom - 1e-6 * ch);
  const r = (qy - top) / ch;
  const k = Math.min(rows - 1, Math.floor(r));
  const slant = diamonds ? r : hexagons ? k + Math.max(0, (r - k - (1 - T)) / T) : k;
  const lo = x0 + (a - va + slant / 2) * cw;
  const hi = x0 + (b + 1 - va - slant / 2) * cw;
  const qx = hi > lo ? Math.min(Math.max(px, lo), hi - 1e-6 * cw) : (lo + hi) / 2;
  if (Math.hypot(px - qx, py - qy) > reach) return null;
  // the stretch pointed at so far, while the point is within `hold` of it (it must still be shown)
  if (held && hold > 0 && held.k >= 0 && held.k < rows && held.y >= a && held.y + held.k <= b) {
    const mx = Math.min(hold, 0.45 * cw);
    const my = Math.min(hold, 0.45 * ch);
    const left = x0 + (held.y - va + held.k / 2) * cw;
    const rowTop = top + held.k * ch;
    if (diamonds) {
      // a diamond's side corners are at its row's top; it reaches a row up and a row down from there
      const dx = Math.abs(qx - (left + cw / 2));
      const dy = Math.abs(qy - rowTop);
      if (dx / (cw / 2 + mx) + dy / (ch + my) <= 1) return held;
    } else if (hexagons) {
      // its upper corners at its row's top, its lower a slant above its bottom; the slants, near the
      // middle, as far up and down as at `hold` in from the sides
      const dx = Math.abs(qx - (left + cw / 2));
      const e = Math.max(0, Math.min(1, (dx - mx) / (cw / 2)));
      const up = rowTop - T * ch * (1 - e) - my;
      const down = rowTop + ch - T * ch * e + my;
      if (dx <= cw / 2 + mx && qy >= up && qy < down) return held;
    } else if (qx >= left - mx && qx < left + cw + mx && qy >= rowTop - my && qy < rowTop + ch + my) return held;
  }
  if (diamonds) {
    // the diamonds are the grid of first and last period turned: turn the point back
    const u = (qx - x0) / cw + va;
    const y = clampInt(Math.floor(u - r / 2), a, b);
    const end = clampInt(Math.floor(u + r / 2), y, b);
    if (end - y < rows) return { y, k: end - y };
    // in a notch of the cut's zigzag: the stretch of the last row shown over the point
    return { y: clampInt(Math.floor(u - (rows - 1) / 2), a, b - rows + 1), k: rows - 1 };
  }
  if (hexagons) {
    const u = (qx - x0) / cw + va;
    const c = hexagonAt(u, r) ?? { y: Math.floor(u), k: 0 };
    // in a notch of the foot's zigzag: the stretch of the last row shown over the point
    if (c.k >= rows) return { y: clampInt(Math.floor(u - (rows - 1) / 2), a, b - rows + 1), k: rows - 1 };
    return { y: clampInt(c.y, a, b - c.k), k: c.k };
  }
  return { y: clampInt(Math.floor((qx - x0) / cw + va - k / 2), a, b - k), k };
}

const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
