// Where marks stand on the triangle's top edge: the geometry of it, pure (no DOM), so that it is tested
// on its own. Internal: the live scape uses it, and it is not one of the package's entry points.
//
// At rest each mark stands over its own period (a run of them at the canvas's side, as far in from it as
// the last must be), as tall as a period is wide, within the host's bounds; two in a row that are wider
// than their periods overlap. Near the period pointed at they come up: its own mark in full, the others
// less the further off they are, and they move aside, only as far as they must to stand clear of one
// another. The period pointed at keeps its place: its own mark stands over it, or nothing does.
//
// None goes past the canvas's sides, and those further off than ROOM times the marks' reach don't move,
// so that the whole edge doesn't stir for one period. Where there is no room for all that (a phone, a
// long series with many marks), the others come up less far off, the furthest first staying as tall as
// they were, and, more slowly, overlap again as at rest, from the furthest in. The one pointed at
// always comes up in full, as far as the canvas is wide enough: too near its side to stand in the
// middle of its period, it stands as near to that as it can, still over it.

import { MARK_LIFT, NEAR_SHARE, type MarkSizes } from './core.ts';

/** Where the top edge is, in the stage's pixels, and the periods along it. */
export type EdgeFrame = {
  /** The left end of the edge, how long it is, and a period's width. */
  x0: number;
  width: number;
  cw: number;
  /** The first period of the view (the camera's left end; a fraction while it moves). */
  va: number;
  /** The canvas's sides, which no mark passes. */
  left: number;
  right: number;
  /** A mark's width over its height. */
  ratio: number;
};

/** A mark: its period, the middle of that along the edge, where the mark stands (its own middle) at rest and now, and how tall it is. */
export type Standing = { period: number; own: number; rest: number; x: number; h: number };

/** Along the edge, beyond where the marks come up (a share of it), until they may overlap as they do at rest. */
const EASE_OFF = 0.4;
/** The marks this many times as far off as any comes up stay where they are. */
const ROOM = 2;
/** The least room kept over a period pointed at that has no mark, either side of its middle (CSS px). */
const BARE = 3;
/** How far down from the edge the marks stay up as the pointer goes into the rows, and how much further until they are down (CSS px). */
const STAY = 14;
const GO = 22;
const SLACK = 1e-6;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Where a period's middle is along the edge. */
export const middleOf = (f: EdgeFrame, period: number): number => f.x0 + (period - f.va + 0.5) * f.cw;

/** How tall marks are at rest. */
export const restHeight = (cw: number, s: MarkSizes): number => clamp(cw, s.least, s.most);

/** `x`, moved in from the canvas's sides as far as something `w` wide must be. */
const inside = (x: number, w: number, f: EdgeFrame): number => (f.right - f.left > w ? clamp(x, f.left + w / 2, f.right - w / 2) : (f.left + f.right) / 2);

/** The marks at rest. `periods` in order, none twice. */
export function standAtRest(periods: readonly number[], f: EdgeFrame, s: MarkSizes): Standing[] {
  const h = restHeight(f.cw, s);
  const w = h * f.ratio;
  const own = periods.map((period) => middleOf(f, period));
  const xs = [...own];
  // in from the canvas's sides, a run keeping its distances, so that none is hidden behind another
  const last = xs.length - 1;
  for (let i = last, most = f.right - w / 2; i >= 0; i--) {
    xs[i] = Math.min(xs[i], most);
    most = xs[i] - (i > 0 ? Math.min(w, own[i] - own[i - 1]) : 0);
  }
  for (let i = 0, least = f.left + w / 2; i <= last; i++) {
    xs[i] = Math.max(xs[i], least);
    least = xs[i] + (i < last ? Math.min(w, own[i + 1] - own[i]) : 0);
  }
  return periods.map((period, i) => {
    const x = inside(xs[i], w, f); // (with marks from side to side, some have no room to keep it)
    return { period, own: own[i], rest: x, x, h };
  });
}

/**
 * The marks with `period` pointed at (whether or not it has one). In the same order, and never two of
 * them the other way round from how they are at rest.
 */
export function standPointed(periods: readonly number[], f: EdgeFrame, s: MarkSizes, period: number): Standing[] {
  const rest = standAtRest(periods, f, s);
  const low = restHeight(f.cw, s);
  if (!rest.length || s.grown <= low) return rest;
  const big = Math.max(low, Math.min(s.grown, (f.right - f.left) / f.ratio));
  const at = middleOf(f, period);
  const near = Math.min(s.near, NEAR_SHARE * f.width);
  const apart = Math.max(near, big * f.ratio); // as far as this they stand clear of one another
  const still = ROOM * apart; // and as far as this they move at all
  const own = rest.findIndex((m) => m.period === period);
  const x = own < 0 ? at : inside(at, big * f.ratio, f);
  const out = [...rest];
  if (own >= 0) out[own] = { ...rest[own], x, h: big };

  /**
   * One side's marks (where they are in the list, outward from the period pointed at), coming up only
   * as far off as a share `q` of what they would, and standing clear of one another as far off as a
   * larger share (`firm`: the first clear of the one pointed at whatever that is); null where there is
   * no room for that.
   */
  const lay = (marks: readonly number[], dir: 1 | -1, q: number, firm: boolean): Standing[] | null => {
    const clear = Math.sqrt(q);
    const n = marks.length;
    const h = new Array<number>(n);
    const need = new Array<number>(n); // how far each must be from the one before it, or the first from the one pointed at
    const limit = new Array<number>(n); // the furthest out it may be
    let before = own < 0 ? { x: at, w: 2 * Math.max(f.cw / 2, BARE) } : { x: rest[own].x, w: big * f.ratio };
    for (let j = 0; j < n; j++) {
      const m = rest[marks[j]];
      const off = Math.abs(m.own - at);
      const d = near * q > 0 ? off / (near * q) : Infinity;
      h[j] = low + (big - low) * (d < 1 ? (1 - d) ** 1.5 : 0);
      const w = h[j] * f.ratio;
      const there = dir * (m.x - before.x); // as far apart as at rest
      const free = (w + before.w) / 2; // and as far as they must be to be clear
      const share = firm && j === 0 ? 1 : clamp(((1 + EASE_OFF) * clear - off / apart) / EASE_OFF);
      need[j] = there >= free ? free : there + (free - there) * share;
      limit[j] = dir * (off >= still ? m.x : dir > 0 ? f.right - w / 2 : f.left + w / 2);
      before = { x: m.x, w };
    }
    for (let j = n - 2; j >= 0; j--) limit[j] = Math.min(limit[j], limit[j + 1] - need[j + 1]);
    let edge = dir * x;
    if (limit[0] - need[0] < edge - SLACK) return null;
    return marks.map((i, j) => {
      edge = Math.min(limit[j], Math.max(dir * rest[i].x, edge + need[j]));
      return { ...rest[i], x: dir * edge, h: h[j] };
    });
  };
  for (const dir of [1, -1] as const) {
    const marks = rest.flatMap((m, i) => (dir * (m.period - period) > 0 ? [i] : []));
    if (!marks.length) continue;
    if (dir < 0) marks.reverse();
    // as far off as there is room for
    let best = lay(marks, dir, 1, true);
    if (!best) {
      const firm = lay(marks, dir, 0, true);
      best = firm ?? lay(marks, dir, 0, false); // (null with marks from one side of the canvas to the other, and no room at all: they stay)
      for (let i = 0, lo = 0, hi = 1; i < 14; i++) {
        const q = (lo + hi) / 2;
        const l = lay(marks, dir, q, !!firm);
        if (l) [best, lo] = [l, q];
        else hi = q;
      }
    }
    best?.forEach((m, j) => (out[marks[j]] = m));
  }
  return out;
}

/**
 * How far the marks come up (0 to 1) with a stretch `k` rows down pointed at, rows `ch` high: in full
 * for a single period, and as the pointer goes down into the rows less and less, so that a hand that
 * slips a row or two doesn't lose them.
 */
export function comeUp(k: number, ch: number): number {
  if (k <= 0) return 1;
  return clamp(1 - (k * ch - Math.max(STAY, ch)) / GO);
}

/** How far over the edge a mark stands, for the line down to its own period: not at all while it is over that, nor at rest. */
export const liftOf = (m: Standing, cw: number): number => MARK_LIFT * clamp(Math.min(Math.abs(m.x - m.own) - cw / 2, Math.abs(m.x - m.rest)) / 4);

/** How strongly a period's label (its middle and width) is drawn, `bottom` above the edge: not where a mark has come up over it. */
export function labelStrength(x: number, width: number, bottom: number, marks: readonly Standing[], f: EdgeFrame): number {
  let hidden = 0;
  for (const m of marks) {
    const over = clamp((m.h + liftOf(m, f.cw) - (bottom - 4)) / 3);
    const beside = Math.abs(m.x - x) - (m.h * f.ratio + width) / 2;
    hidden = Math.max(hidden, over * clamp(1 - beside / 4));
  }
  return 1 - hidden;
}
