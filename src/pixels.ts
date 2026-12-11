// Small cells drawn pixel by pixel (since 0.10.0, 2026-12-11). Where a scape's cells are narrower than
// a CSS pixel or two (PIXEL_CELLS), drawing each as a shape costs as much as there are cells (a picture
// of 1,500 periods has 1,125,750), and its smoothed edges are a blur anyway. Here each device pixel is
// given instead the colour of the one stretch under its middle, so a picture costs as much as it has
// pixels, at any length. Every pixel shows a stretch that is there: nothing is blended into a colour no
// stretch has. Pure: it fills a buffer of pixels, which the live scape and the thumbnails put on their
// canvases (scape.ts, thumbnails.ts); no DOM, so that it is tested in Node.
//
// It draws what the shapes did: any shape, each row as strongly as it is drawn (filling in, under a
// cut), a stretch half out of the frame faint (a camera moving), the top row's upper halves cut off,
// and the look's lines, found between neighbouring pixels whose stretches' classes differ. Bricks are
// the shapes' own to the pixel: a brick is the pixels inside its edges, each rounded once as the
// shapes round them.

import { HEX_SLANT, NONE, type Shape } from './core.ts';

/** Whether this machine keeps its numbers' bytes lowest first, as ImageData's pixels then read as one number each: [r, g, b, a] is a + b + g + r, highest first. */
const LITTLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/** A colour as one number, as a Uint32Array over an ImageData's bytes holds a pixel (r, g, b, a in 0 to 255). */
export function packRgba(r: number, g: number, b: number, a = 255): number {
  return LITTLE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}
/** A packed colour's r, g, b and a. */
export function unpackRgba(c: number): [number, number, number, number] {
  return LITTLE ? [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24] : [c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, c & 255];
}
const alphaOf = (c: number): number => (LITTLE ? c >>> 24 : c & 255);
const withAlpha = (c: number, a: number): number => (LITTLE ? ((c & 0xffffff) | (a << 24)) >>> 0 : ((c & 0xffffff00) | a) >>> 0);

/**
 * Where the cells are, in a unit (the scape's CSS pixels) of which there are `dpr` device pixels: the
 * periods `va` to `vb` (vb not included; fractions while a camera moves) across the top, period `va`
 * starting at `x0`; the top edge at `top`; a period `cw` wide, a row `ch` high. As the shapes are laid
 * out: the stretch of k + 1 periods from y is a diamond whose side corners are at row k, the brick
 * of row k from half-period 2y + k to 2y + k + 2, or the hexagon over that brick (hexagonCorners).
 */
export type Geometry = {
  readonly shape: Shape;
  readonly dpr: number;
  readonly x0: number;
  readonly top: number;
  readonly cw: number;
  readonly ch: number;
  readonly va: number;
  readonly vb: number;
};

/** What the cells are: a series' cells as bytes, their colours, and how strongly each row is drawn. */
export type Cells = {
  /** The series' first period, and how many periods its table has. */
  readonly first: number;
  readonly length: number;
  /** Each cell's byte (stepsFor), row by row as cellIndex stores them. */
  readonly table: Uint8Array;
  /** Each byte's colour (256 of them, packRgba; NONE's the gap colour). */
  readonly colors: Uint32Array;
  /**
   * How strongly each row is drawn, from 0 to 1, top down: rows past the end of the list, and from
   * the first at 0 on, are not drawn.
   */
  readonly rows: ArrayLike<number>;
};

/** The look's lines: each cell's class (lineClasses), the lines' colour (packRgba) and width in device pixels. */
export type PixelLines = { readonly classes: Uint8Array; readonly color: number; readonly width: number };

/** A box of device pixels on a canvas: the part the buffer covers. */
export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/**
 * The cell width, in CSS pixels, below which cells are drawn pixel by pixel, by shape, unless told
 * otherwise (README, "Long series"). In CSS pixels, not the device's: what the shapes cost is how many
 * cells there are, whatever the screen's pixels. Diamonds below 2, where the shapes' smoothed edges
 * and the pixels look alike; bricks below 4, since a brick drawn pixel by pixel is the same as its
 * shape (their edges are rounded alike) and bricks as shapes cost the most; hexagons below 4 too,
 * since as shapes they cost more still (each colour one path of many sides: at 3 pixels a cell, 16 ms
 * a frame where diamonds take 3).
 */
export const PIXEL_CELLS: Readonly<Record<Shape, number>> = { diamonds: 2, bricks: 4, hexagons: 4 };

/** How wide cells are drawn pixel by pixel, a host's way: one width for every shape, or a width by shape (each left out the default). */
export type PixelCells = number | Partial<Record<Shape, number>>;

/** Whether cells `cw` CSS pixels wide, of a shape, are drawn pixel by pixel: under the host's width (`setting`), else PIXEL_CELLS. */
export function byPixels(cw: number, shape: Shape, setting?: PixelCells): boolean {
  const under = typeof setting === 'number' ? setting : (setting?.[shape] ?? PIXEL_CELLS[shape]);
  return cw < under;
}

// Buffers kept from one picture to the next (a frame draws one or two): each pixel's class and row,
// the lines' strength at each pixel, and the bricks' columns and rows.
let marks = new Int32Array(0);
let reach = new Float32Array(0);
let spread = new Float32Array(0);
const ints = [new Int32Array(0), new Int32Array(0)];
const NOKEY = -0x80000000; // (a pixel column in no half-period: periods may be numbered below 0)
/** A buffer of at least n numbers, kept for the next picture. */
function scratchInt(which: number, n: number): Int32Array {
  if (ints[which].length < n) ints[which] = new Int32Array(n);
  return ints[which];
}

/**
 * The cells drawn into `out` (box.width × box.height pixels, a Uint32Array over an ImageData's bytes,
 * the box's top left corner its first), cleared first: each pixel the colour of the stretch under its
 * middle, or none. Then the lines, where given, over them.
 */
export function drawPixels(out: Uint32Array, box: Box, g: Geometry, cells: Cells, lines?: PixelLines | null): void {
  const W = box.width;
  const H = box.height;
  out.fill(0, 0, W * H);
  // the rows drawn: up to the first at 0
  let rows = 0;
  while (rows < cells.rows.length && cells.rows[rows] > 0) rows++;
  if (!rows || W <= 0 || H <= 0) return;
  // where each row's cells start in the table, less its first period (a cell's index is its row's and its first period)
  const len = cells.length;
  const base = new Float64Array(rows);
  for (let k = 0; k < rows; k++) base[k] = k * len - (k * (k - 1)) / 2 - cells.first;
  // the periods drawn, and the series' own
  const ya = Math.max(Math.floor(g.va), cells.first);
  const yb = Math.min(Math.ceil(g.vb), cells.first + len);
  const { table, colors } = cells;
  const ra = cells.rows;
  // each pixel's class for lines (its row × 256 + its class), or -1
  const classes = lines ? lines.classes : null;
  if (classes && marks.length < W * H) marks = new Int32Array(W * H);
  if (classes) marks.fill(-1, 0, W * H);
  const { va, vb } = g;
  /** A pixel at o of a cell: its colour, as strongly as its row and as much of it as is in the frame. */
  const put = (o: number, idx: number, k: number, inside: number) => {
    const c = colors[table[idx]];
    const a = ra[k] * (inside < 1 ? inside : 1);
    out[o] = a >= 1 ? c : withAlpha(c, Math.round(alphaOf(c) * a));
  };

  if (g.shape === 'diamonds') {
    // A pixel's middle at u periods along the top from period 0 and r rows down is in the stretch from
    // floor(u - r/2) to floor(u + r/2) (the grid of first period by last period, turned).
    const d = g.dpr;
    const du = 1 / (d * g.cw);
    const u0 = ((box.x + 0.5) / d - g.x0) / g.cw + va;
    for (let py = 0; py < H; py++) {
      const r = ((box.y + py + 0.5) / d - g.top) / g.ch;
      if (r < 0) continue; // (the top row's upper halves, above the edge)
      if (r > rows + 1) break;
      const half = r / 2;
      // the pixels whose stretches start at ya or later and end before yb
      const lo = Math.max(0, Math.floor((ya + half - u0) / du) - 1);
      const hi = Math.min(W, Math.ceil((yb - half - u0) / du) + 1);
      const row = py * W;
      for (let px = lo; px < hi; px++) {
        const u = u0 + px * du;
        const s = Math.floor(u - half);
        const e = Math.floor(u + half);
        if (s < ya || e >= yb) continue;
        const k = e - s;
        if (k >= rows) continue;
        const inside = Math.min(s + 1 - va, vb - e);
        if (inside <= 0) continue;
        const idx = base[k] + s;
        put(row + px, idx, k, inside);
        // (lines only between stretches wholly in the frame)
        if (classes && inside >= 1) marks[row + px] = (k << 8) | classes[idx];
      }
    }
  } else if (g.shape === 'hexagons') {
    // A pixel's middle u periods along the top and r rows down: in row k = floor(r) between the row's
    // upper and lower corners; in the zigzag under them, row k's where it is inside its lower sides,
    // else row k + 1's (hexagonAt, written out here for speed).
    const T = HEX_SLANT;
    const d = g.dpr;
    const du = 1 / (d * g.cw);
    // (a pixel's u from its column on the canvas, not in the box: the same number whatever the box, so
    // that a middle a hair from a slanted side goes the same way in either)
    const c0 = va - g.x0 / g.cw;
    const u0 = (box.x + 0.5) * du + c0;
    for (let py = 0; py < H; py++) {
      const r = ((box.y + py + 0.5) / d - g.top) / g.ch;
      if (r < 0) continue; // (the top row's tops, above the edge)
      if (r > rows + 1) break;
      const k0 = Math.floor(r);
      const z = (r - k0 - (1 - T)) / T;
      const half = k0 / 2;
      const lo = Math.max(0, Math.floor((ya + half - u0) / du) - 1);
      const hi = Math.min(W, Math.ceil((yb - half - u0) / du) + 1);
      const row = py * W;
      for (let px = lo; px < hi; px++) {
        const w = (box.x + px + 0.5) * du + c0 - half;
        let s = Math.floor(w);
        let k = k0;
        if (z > 0 && Math.abs(w - s - 0.5) > (1 - z) / 2) {
          s = Math.floor(w - 0.5);
          k = k0 + 1;
        }
        if (k >= rows || s < ya || s + k >= yb) continue;
        const inside = Math.min(s + 1 - va, vb - (s + k));
        if (inside <= 0) continue;
        const idx = base[k] + s;
        put(row + px, idx, k, inside);
        if (classes && inside >= 1) marks[row + px] = (k << 8) | classes[idx];
      }
    }
  } else {
    // Bricks: each the pixels inside its edges, rounded as the shapes round them (an edge in
    // half-periods, `key`, at round((x0 + (key / 2 - va) × cw) × dpr)). Pixel column px is inside the
    // half-period whose rounded edge is the last at or before it (keyAt), and so in the brick of row k
    // that holds that half-period; a pixel row, likewise, in the row whose rounded top is the last at
    // or before it (rowAt).
    const d = g.dpr;
    const k0 = 2 * ya;
    const k1 = 2 * yb - 1; // (the last half-period of the last period drawn)
    const keyAt = scratchInt(0, W);
    keyAt.fill(NOKEY, 0, W);
    for (let key = k0; key <= k1; key++) {
      const from = Math.round((g.x0 + (key / 2 - va) * g.cw) * d) - box.x;
      const to = Math.round((g.x0 + ((key + 1) / 2 - va) * g.cw) * d) - box.x;
      for (let px = Math.max(0, from); px < Math.min(W, to); px++) keyAt[px] = key;
    }
    const rowAt = scratchInt(1, H);
    rowAt.fill(-1, 0, H);
    for (let k = 0; k < rows; k++) {
      const from = Math.round((g.top + k * g.ch) * d) - box.y;
      const to = Math.round((g.top + (k + 1) * g.ch) * d) - box.y;
      if (from >= H) break;
      for (let py = Math.max(0, from); py < Math.min(H, to); py++) rowAt[py] = k;
    }
    for (let py = 0; py < H; py++) {
      const k = rowAt[py];
      if (k < 0) continue;
      const row = py * W;
      let last = NaN; // (no brick yet: a period may be numbered -1)
      let lastIdx = 0;
      let inside = 0;
      for (let px = 0; px < W; px++) {
        const key = keyAt[px];
        if (key === NOKEY || key - k < k0) continue;
        const y = (key - k) >> 1;
        if (y !== last) {
          last = y;
          inside = y + k < yb ? Math.min(y + 1 - va, vb - (y + k)) : 0;
          lastIdx = base[k] + y;
        }
        if (inside <= 0) continue;
        put(row + px, lastIdx, k, inside);
        if (classes && inside >= 1) marks[row + px] = (k << 8) | classes[lastIdx];
      }
    }
  }
  if (lines && classes) drawLines(out, W, H, ra, lines);
}

/**
 * The lines: wherever a pixel's stretch and its right or lower neighbour's are of different classes,
 * on the pixel, as strongly as the lower of the two stretches' rows (a line comes with the longer
 * stretch's row, as the shapes' lines do); widened to the lines' width, then laid over the cells.
 */
function drawLines(out: Uint32Array, W: number, H: number, ra: ArrayLike<number>, lines: PixelLines): void {
  const n = W * H;
  if (reach.length < n) {
    reach = new Float32Array(n);
    spread = new Float32Array(n);
  }
  reach.fill(0, 0, n);
  let any = false;
  for (let py = 0; py < H; py++) {
    const row = py * W;
    const down = py + 1 < H;
    for (let px = 0; px < W; px++) {
      const o = row + px;
      const m = marks[o];
      if (m < 0) continue;
      let k = -1;
      if (px + 1 < W) {
        const r = marks[o + 1];
        if (r >= 0 && (r & 255) !== (m & 255)) k = (r > m ? r : m) >> 8;
      }
      if (down) {
        const b = marks[o + W];
        if (b >= 0 && (b & 255) !== (m & 255)) {
          const kb = (b > m ? b : m) >> 8;
          if (kb > k) k = kb;
        }
      }
      if (k >= 0) {
        reach[o] = ra[k];
        any = true;
      }
    }
  }
  if (!any) return;
  // Wider than a pixel: each line pixel spreads to the pixels within the width, from ceil((w - 1) / 2)
  // before it to floor((w - 1) / 2) after (a line between two pixels is drawn on the first of them),
  // across and then down; where two meet, the stronger.
  const w = Math.max(1, Math.round(lines.width));
  const scale = Math.min(1, lines.width / w) * (alphaOf(lines.color) / 255);
  if (w > 1) {
    const before = Math.floor((w - 1) / 2);
    const after = Math.ceil((w - 1) / 2);
    spread.fill(0, 0, n);
    for (let py = 0; py < H; py++) {
      const row = py * W;
      for (let px = 0; px < W; px++) {
        const v = reach[row + px];
        if (v <= 0) continue;
        const to = Math.min(W - 1, px + after);
        for (let j = Math.max(0, px - before); j <= to; j++) if (spread[row + j] < v) spread[row + j] = v;
      }
    }
    reach.fill(0, 0, n);
    for (let py = 0; py < H; py++) {
      const row = py * W;
      const from = Math.max(0, py - before);
      const to = Math.min(H - 1, py + after);
      for (let px = 0; px < W; px++) {
        const v = spread[row + px];
        if (v <= 0) continue;
        for (let j = from; j <= to; j++) if (reach[j * W + px] < v) reach[j * W + px] = v;
      }
    }
  }
  const lc = lines.color;
  const lr = LITTLE ? lc & 255 : lc >>> 24;
  const lg = (lc >>> (LITTLE ? 8 : 16)) & 255;
  const lb = (lc >>> (LITTLE ? 16 : 8)) & 255;
  for (let o = 0; o < n; o++) {
    const v = reach[o];
    if (v <= 0) continue;
    const s = v * scale;
    const c = out[o];
    const ca = alphaOf(c);
    if (ca === 0 || s >= 1) {
      out[o] = packRgba(lr, lg, lb, Math.round(s * 255));
      continue;
    }
    // the line over the cell (both unpremultiplied): source over
    const r = LITTLE ? c & 255 : c >>> 24;
    const g = (c >>> (LITTLE ? 8 : 16)) & 255;
    const b = (c >>> (LITTLE ? 16 : 8)) & 255;
    const under = (ca / 255) * (1 - s);
    const A = s + under;
    out[o] = packRgba(Math.round((lr * s + r * under) / A), Math.round((lg * s + g * under) / A), Math.round((lb * s + b * under) / A), Math.round(A * 255));
  }
}

/** A list of colours by byte (stepsFor's), packed: `css[i]`'s for byte i, the last (the gap colour) for NONE. */
export function packColors(rgba: readonly (readonly [number, number, number, number])[]): Uint32Array {
  const out = new Uint32Array(256);
  const last = rgba.length - 1;
  for (let i = 0; i < last && i < 256; i++) out[i] = packRgba(...rgba[i]);
  if (last >= 0) out[NONE] = packRgba(...rgba[last]);
  return out;
}
