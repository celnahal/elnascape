// Lines between stretches that differ (since 0.9.0): along the cells' edges, wherever two neighbouring
// stretches are of different classes (categories, or the bands between a look's line levels). Pure:
// what to draw, as points [key, row] on the triangle (outlineOf's: the key in half-periods along the
// top, the row in rows down), which the live scape and thumbnails turn into pixels and the SVG into a
// path. The lines follow the cells exactly, so they are steps where the cells are large and look
// smooth where they are small; they never cut a cell, and never stand for a stretch that isn't there.

import { NONE, STRENGTHS, categorySteps, categoryCount, cellCount, cellIndex, hexagonCorners, isCategorical, lengthOf, lineLevels, type Look, type AnySeries, type Shape } from './core.ts';

/** A point on the triangle: [key, row], as outlineOf's. */
export type Point = readonly [number, number];
/** A line from one point to another. */
export type Segment = readonly [Point, Point];

/** Two places closer than this are one: as far off as floating point puts a place worked out another way. */
const HAIR = 1e-10;
/**
 * Whether a place is on the upper side of a level. One exactly on a level goes outward, away from the
 * middle, on either side alike: 0.25 is under the level 0.25, 0.75 over the level 0.75. That is the rule
 * the eleven steps' colours keep at their edges (scaleOf), so lines at STEP_EDGES run just where those
 * colours change. (Until 0.4.0 a place on a level was over it on both sides, and under the middle the
 * line ran on the wrong side of it.) The middle itself is over the level 0.5.
 */
const isPast = (p: number, level: number): boolean => (level < 0.5 ? p > level + HAIR : p >= level - HAIR);

/**
 * Each cell's class for lines, row by row as cellIndex stores them, NONE for a stretch with no place
 * (or category); or null where the look draws no lines. A category series' class is its category
 * (any other, one), from its bytes (`steps`, categorySteps') if given; a place series' is how many of
 * the look's levels its place is past (isPast).
 */
export function lineClasses(s: AnySeries, look: Look, steps?: Uint8Array): Uint8Array | null {
  const levels = lineLevels(look);
  if (!levels) return null;
  const len = lengthOf(s);
  if (isCategorical(s)) {
    const t = steps ?? categorySteps(s, categoryCount(look));
    return t.map((v) => (v === NONE ? NONE : Math.floor(v / STRENGTHS)));
  }
  const out = new Uint8Array(cellCount(Math.max(0, len))).fill(NONE);
  for (let k = 0; k < len; k++) {
    for (let i = 0; i + k < len; i++) {
      const p = s.place(i, k);
      if (p === null || p === undefined || Number.isNaN(p)) continue;
      let band = 0;
      while (band < levels.length && isPast(p, levels[band])) band++;
      out[cellIndex(len, i, k)] = band;
    }
  }
  return out;
}

/**
 * The lines among the stretches of the periods a to b (b not included), down to `rows` rows, where
 * two neighbouring stretches' classes differ, by row: `byRow[k]` holds those that come with the row
 * of stretches k + 1 periods long (drawn with it, and as strongly). classAt(y, k): the class of the
 * stretch of k + 1 periods from y, or -1 for none there (no line beside it).
 *
 * Diamonds (the grid of first period by last period, turned): a stretch's two upper sides, each
 * shared with a stretch a period shorter, one ending with it and one starting with it. Bricks: the side
 * between two bricks of a row, and the two halves of a brick's top, under the two bricks above it.
 * Hexagons: as bricks, with its two upper sides slanted (hexagonCorners); the top row's are above the
 * edge, cut off.
 */
export function lineSegments(shape: Shape, a: number, b: number, rows: number, classAt: (y: number, k: number) => number): Segment[][] {
  const byRow: Segment[][] = [];
  for (let k = 0; k < rows; k++) {
    const row: Segment[] = [];
    byRow.push(row);
    for (let y = a; y + k < b; y++) {
      const c = classAt(y, k);
      if (c < 0) continue;
      const key = 2 * y + k;
      if (shape === 'hexagons') {
        const [tip, ur, lr, , , ul] = hexagonCorners(y, k);
        if (y + 1 + k < b) {
          const next = classAt(y + 1, k);
          if (next >= 0 && next !== c) row.push([ur, lr]);
        }
        if (k === 0) continue;
        const left = classAt(y, k - 1);
        const right = classAt(y + 1, k - 1);
        if (left >= 0 && left !== c) row.push([ul, tip]);
        if (right >= 0 && right !== c) row.push([tip, ur]);
      } else if (shape === 'diamonds') {
        if (k === 0) continue;
        const left = classAt(y, k - 1); // the stretch a period shorter that starts with it
        const right = classAt(y + 1, k - 1); // and the one that ends with it
        if (left >= 0 && left !== c) row.push([[key, k], [key + 1, k - 1]]);
        if (right >= 0 && right !== c) row.push([[key + 1, k - 1], [key + 2, k]]);
      } else {
        if (y + 1 + k < b) {
          const next = classAt(y + 1, k);
          if (next >= 0 && next !== c) row.push([[key + 2, k], [key + 2, k + 1]]);
        }
        if (k === 0) continue;
        const left = classAt(y, k - 1);
        const right = classAt(y + 1, k - 1);
        if (left >= 0 && left !== c) row.push([[key, k], [key + 1, k]]);
        if (right >= 0 && right !== c) row.push([[key + 1, k], [key + 2, k]]);
      }
    }
  }
  return byRow;
}

/**
 * Segments joined into runs wherever one ends where the next begins (for a compact SVG path): each run
 * a list of points, to be drawn as one line through them.
 */
export function joinSegments(segments: readonly Segment[]): Point[][] {
  const id = (p: Point) => `${p[0]},${p[1]}`;
  const from = new Map<string, number[]>();
  segments.forEach(([p, q], i) => {
    for (const end of [id(p), id(q)]) {
      let list = from.get(end);
      if (!list) from.set(end, (list = []));
      list.push(i);
    }
  });
  const used = new Uint8Array(segments.length);
  const runs: Point[][] = [];
  /** The next unused segment touching `at`, taken, with the point at its far end. */
  const next = (at: Point): Point | null => {
    for (const i of from.get(id(at)) ?? []) {
      if (used[i]) continue;
      used[i] = 1;
      const [p, q] = segments[i];
      return id(p) === id(at) ? q : p;
    }
    return null;
  };
  segments.forEach(([p, q], i) => {
    if (used[i]) return;
    used[i] = 1;
    const run: Point[] = [p, q];
    for (let end = next(q); end; end = next(run[run.length - 1])) run.push(end);
    for (let start = next(p); start; start = next(run[0])) run.unshift(start);
    runs.push(run);
  });
  return runs;
}
