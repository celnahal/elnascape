// The live scape: a series' timeline and its triangle, drawn on canvas, operated by pointer, finger and
// keys. Everything around it (pickers, legends, the words about a stretch, the address, sizing rules of
// a page) belongs to the host, which drives the scape with the methods below and listens to its events.
//
// The triangle is a camera over the series' whole triangle. Choosing periods on the timeline (drag
// either end, or the band between them) moves and scales the camera so that the stretches inside the
// chosen periods fill the frame; where the timeline sits above the triangle a funnel joins the two. A
// click on a cell zooms to its stretch. Every move animates (unless motion is reduced, or the host asks
// for one at once): within a series the camera glides; a new series fades in where the last one faded
// out, settling a few pixels into place; a new look or new places crossfade; and the first time the
// triangle comes into view it fills from the top row down. The camera never travels from one series'
// periods to another's.
//
// The triangle's edges hold the pointer: just outside it, the pointer still points at the nearest
// stretch on its edge (pick.ts), so that a hand can run along the top row or up a side without falling
// off, however small the cells; and the stretch pointed at keeps the pointer a little past its border.
// On touch, a finger held still and then slid points the same way. Pointing at the timeline shows the
// period under the pointer and a ghost of the handle a click would move.
//
// However few periods are chosen, the timeline's handles leave room between them (brush.ts), so that
// the stretch can always be slid as well as resized; and its dates, over the timeline, drag what they
// name: an end each, or, written together, the stretch.
//
// A marked period has a dot in its cell, or a mark of the host's own shape; marks may stand on the
// triangle's top edge instead, and then they come up near the period pointed at and move aside for one
// another (marks.ts). Those, and the periods' labels that make way for them, are on the overlay, so
// that pointing never draws the triangle again; a frame is asked for only while they move.
//
// Ported from the Seasonscape explorer of sports.elnahal.com (2026-12-08): its drawing, camera,
// pointer, touch and keys, with its numbers, so that the site looks the same through it. Its magnifier
// came too, and went in 0.4.0 (2026-12-08): it went away just where the reader wanted it, off the edge.

import {
  ASPECT,
  BOTTOM,
  DEFAULT_LOOK,
  NONE,
  bandAbove,
  categoryCss,
  cellIndex,
  isCategorical,
  lengthOf,
  lookCss,
  markedPeriods,
  markSizes,
  HEX_SLANT,
  outlineOf,
  outlineUnder,
  sameLook,
  stepsFor,
  type Look,
  type AnySeries,
  type MarkOptions,
  type MarkShape,
  type Shape,
  type Theme,
} from './core.ts';
import { edgeAt, HANDLE_GAP, handlesAt, innerMargin } from './brush.ts';
import { isCovered, type Above } from './cover.ts';
import { depthWeight, labelUnder } from './depth.ts';
import { forcedColors, luminance, make, resolveColor, rgbaOf, textStyleOf, type TextStyle } from './dom.ts';
import { lineClasses, lineSegments } from './lines.ts';
import { comeUp, labelStrength, liftOf, middleOf, restHeight, standAtRest, standPointed, type EdgeFrame, type Standing } from './marks.ts';
import { pickCell } from './pick.ts';
import { byPixels, drawPixels, packColors, packRgba, type PixelCells } from './pixels.ts';

/** A stretch, by its first and last period (inclusive). */
export type Cell = { readonly a: number; readonly b: number };

/** What moved the periods shown: the host (`api`), a new series, or the reader, and how. */
export type Cause = 'api' | 'series' | 'drag' | 'click' | 'open' | 'whole' | 'key';
/** How a stretch came to be pointed at: a mouse, the keys, a first tap, a finger held and slid, the timeline. */
export type Via = 'pointer' | 'keyboard' | 'tap' | 'hold' | 'timeline';
/** A box in the window's pixels. */
export type Box = { top: number; bottom: number; left: number; right: number };

export type ScapeEvents = {
  /**
   * The periods shown came to rest. `step`: the reader made a move of their own (a click, a drag, a
   * stretch opened, the whole series, Escape), which a host may make a step in the browser's history;
   * false for the keys on a handle and for the host's own calls.
   */
  settle: { a: number; b: number; cause: Cause; step: boolean };
  /** The periods chosen changed, settled or not (a drag in progress): for words that follow the selection as it moves. */
  select: { a: number; b: number };
  /**
   * What the scape points at changed: the stretch under the pointer, else the keyboard's cursor, else a
   * first tap, else a period pointed at on the timeline; null when none (the host then speaks of the
   * periods shown, `selection`).
   */
  point: { cell: Cell | null; via: Via | null };
  /** The keyboard's cursor moved to a stretch (for a host to announce it). */
  cursor: { cell: Cell };
  /**
   * A tooltip for a stretch belongs at (x, y) in the window, `gap` pixels off; or, for a finger, over
   * `around` (the box under the finger, which would hide a tip below it, and the marks come up by it).
   * `above`: where marks have come up by the point, the top of them: a tip with no room under the
   * point goes over that. `hint`: a first tap (or a finger lifted after sliding), which a second tap
   * on the same stretch opens.
   */
  tip: { cell: Cell; via: Via; x: number; y: number; gap: number; around?: Box; above?: number; hint?: 'tap' };
  /** The tooltip goes, after `delay` ms. */
  tiphide: { delay: number };
  /**
   * The depth changed: the longest stretch shown, in periods (null: every one). `done` is false while
   * the reader drags the depth's handle, true when it comes to rest, after keys and after `setDepth`;
   * `step` as for `settle` (the end of a drag).
   */
  depth: { depth: number | null; cause: Cause; step: boolean; done: boolean };
};

export type Labels = {
  /**
   * A period's name. `room`: the width in CSS pixels of its column over the triangle, where a shorter
   * name may be wanted ('1917-18', '17-18', '1917'); left out for the timeline's tags and the
   * handles' values. Default String.
   */
  period: (p: number, room?: number) => string;
  /**
   * The least distance between two period labels over the triangle, at a column width of `room`.
   * Default: the widest label's width and 14 pixels.
   */
  periodSpacing?: (room: number) => number;
  /** A label under the timeline, at the start of period p. Default String. */
  tick: (p: number) => string;
  /** A row's label down the triangle's left: its stretches' length, whether it is the bottom row (every period shown), and the periods shown. */
  row: (length: number, whole: boolean, shown: Cell) => string;
  /** The handles' accessible names. */
  first: string;
  last: string;
  /** The accessible name of the band between the handles, which slides the periods shown (its value is said with `period`). */
  range: string;
  /** The depth's handle's accessible name (its value is said with `row`). */
  depth: string;
  /**
   * The triangle's accessible name, for either kind of series. (A method, so that a host's
   * `(s: Series) => ...` for its place series fits.)
   */
  name(series: AnySeries): string;
  /** The triangle's accessible role description. */
  kind: string;
};

/**
 * A tooltip the scape shows and hides itself (the `tip` option): the package's own (createTip, from
 * its own module, so that a host with a tooltip of its own doesn't load it), or any with these three.
 */
export interface Tip {
  show(e: ScapeEvents['tip']): void;
  hide(delay: number): void;
  destroy(): void;
}

export type ScapeOptions = {
  look?: Look;
  /** 'auto' (the default) follows the reader's system. */
  theme?: 'auto' | Theme;
  /** Default: the reader's prefers-reduced-motion. A function is asked at each move. */
  reducedMotion?: boolean | (() => boolean);
  /** The funnel from the timeline to the triangle. 'auto' (the default): where the timeline sits right above the triangle. */
  funnel?: boolean | 'auto';
  /**
   * The least room between the timeline's handles, in CSS pixels (default HANDLE_GAP, 24). Where the
   * periods chosen are narrower, the handles stand either side of them, so that there is always
   * something to slide them by. 0: the handles come up against each other.
   */
  handleGap?: number;
  /** Labels under the timeline. Default true. */
  ticks?: boolean;
  /**
   * How far outside the triangle (CSS pixels) the pointer still points at the nearest stretch on its
   * edge: over the top, the period under it; beside a side, the stretch on that side at its height;
   * under the foot, the periods shown. 0 for only inside. Default REACH (40).
   */
  reach?: number;
  /**
   * How far past its border (CSS pixels, at most nearly half a cell) the pointer goes before the
   * stretch pointed at lets it go to the next. 0 for none. Default HOLD (3).
   */
  hold?: number;
  /** The triangle's height over its width. Default ASPECT (0.8: cells 10 wide and 8 high). */
  aspect?: number;
  /** How long each animation takes (ms; 0 for none), and how far a new series settles into place (CSS px). Default MOTION. */
  motion?: Partial<Motion>;
  /** Fill in from the top row down the first time the triangle is seen. Default true. */
  fillIn?: boolean;
  /**
   * Cells narrower than this many CSS pixels are drawn pixel by pixel: each pixel the colour of the
   * stretch under its middle (pixels.ts), at a cost that doesn't grow with the series' length; wider
   * ones as shapes, their edges smoothed. One width for every shape, or `{ diamonds, bricks, hexagons }`;
   * 0 for shapes always. Default PIXEL_CELLS: diamonds under 2, bricks and hexagons under 4.
   */
  pixelCells?: PixelCells;
  /** The triangle's greatest height, in CSS pixels. Default none: as wide as its box. */
  maxHeight?: number;
  /** The triangle centred in its box (the default), or at its start. */
  align?: 'center' | 'start';
  /** Room kept free beside the triangle for its rows' labels: on each side when centred, on the left at the start. Default 0. */
  inset?: number;
  labels?: Partial<Labels>;
  /**
   * A tooltip the scape shows and hides: `createTip(words)`, the package's own with the host's words
   * for a stretch. The scape destroys it with itself (or when another replaces it). Left out, the
   * scape shows none, and a host places its own from the `tip` and `tiphide` events.
   */
  tip?: Tip;
  /**
   * The depth's handle on the triangle's right side, for the reader to cut its rows with (setDepth).
   * Default false: a scape dropped into a page has no depth of the reader's own, which is a control
   * few readers need; a host that wants one says so.
   */
  depthHandle?: boolean;
  /**
   * How the marked periods (the series' `marks`) are drawn: `{ shape, on, least, most, grown, near }`.
   * Default: a dot in each one's cell. `shape`: a host's own. `on: 'edge'`: standing on the triangle's
   * top edge, where they come up near the period pointed at. The whole of it is given at once: setOptions
   * replaces it.
   */
  marks?: MarkOptions;
  /**
   * Which rows are labelled down the triangle's left, by their stretches' length in periods: a list
   * (`[5, 18, 25, 35]`), or a function of the periods shown and the depth (null: every row), asked at
   * each draw. Exactly those, where they fit: a label within 15 pixels of the one above it, or with
   * no room beside the triangle (`inset` makes room), is left out. Default: the scape's own, 1, 5, 10,
   * 20, 25, 50, 75, 100 ... periods, and the last row shown and the bottom row.
   */
  rows?: readonly number[] | ((shown: Cell, depth: number | null) => readonly number[]);
  /** A click (or a tap) on a row's label cuts the rows there (setDepth); on the last row shown's label, gives every row back. Default false, as depthHandle. */
  clickRows?: boolean;
};

export interface Scape {
  /** The elements the scape draws in: its timeline, its triangle's box and the triangle's canvas (focusable). */
  readonly timeline: HTMLElement;
  readonly stage: HTMLElement;
  readonly triangle: HTMLCanvasElement;
  /** The series shown. */
  readonly series: AnySeries;
  /** The periods shown (where a move is heading, while it moves). */
  readonly selection: Cell;
  /** What is pointed at (see the `point` event), or null. */
  readonly pointed: Cell | null;
  /** True while the camera glides or a series fades in: pointing waits. */
  readonly busy: boolean;
  /**
   * Show another series where the last one was: its periods a..b, or all of them. It fades in over the
   * last unless `animate` is false: then it is drawn at once, as when motion is reduced (for a series
   * renamed, say, whose picture is the same). Either way the keyboard's cursor goes, the
   * stretch pointed at goes until the fade is over (a mouse resting on the triangle then points into
   * the new series), and it settles (`settle`, cause 'series', step false).
   */
  setSeries(series: AnySeries, range?: { a?: number; b?: number; animate?: boolean }): void;
  /** Show the periods a..b (inclusive) of the series; the camera glides there unless `animate` is false. */
  show(a: number, b: number, options?: { animate?: boolean }): void;
  /** Show every period of the series. */
  showAll(options?: { animate?: boolean }): void;
  /**
   * The longest stretch shown, in periods: the rows from the top down to stretches this long, the rows
   * under them faint (--elnascape-below-depth) and out of reach. null (the default) for every row. It
   * stays as the periods shown change, and across series: where fewer periods are shown, every row is.
   */
  readonly depth: number | null;
  /** Cut the rows at a depth (null: every row); the cut glides there unless `animate` is false. */
  setDepth(depth: number | null, options?: { animate?: boolean }): void;
  /** Draw with another look (palette, scale, shape): a crossfade. */
  setLook(look: Look): void;
  readonly look: Look;
  /** The series' places changed (the host's own comparison, say): a crossfade to the new colours. */
  placesChanged(): void;
  /** Change options (size, funnel, ticks, labels, theme ...), and lay out again. */
  setOptions(options: Partial<ScapeOptions>): void;
  /** Lay out again: the boxes changed size or place in a way the scape cannot see. */
  layout(): void;
  /** Read the colours of the page (the --elnascape-* properties, the font) again, and draw. */
  refreshTheme(): void;
  /** The room around the triangle: the band above it (funnel and labels), below it, and its aspect. */
  measure(): { top: number; bottom: number; aspect: number; funnel: boolean; width: number; height: number };
  /** A stretch's colour as CSS, or null for one outside the series. */
  colorOf(cell: Cell): string | null;
  /** Whether the series has a stretch with no place (drawn in the palette's gap colour). */
  hasGaps(): boolean;
  /** Whether a click was the scape's own (on the triangle where it points at a stretch, one that opened a stretch, or on the timeline): a host's click handler around it should then do nothing. */
  isOwnClick(e: MouseEvent): boolean;
  on<K extends keyof ScapeEvents>(type: K, f: (e: ScapeEvents[K]) => void): () => void;
  destroy(): void;
}

/** Periods on screen, by number: from a to b, b not included; fractions while moving. */
type View = { a: number; b: number };
/** A stretch inside: its first period y and its length less one, k. */
type ICell = { y: number; k: number };
type Swap = { from: AnySeries; view: View; sel: { a: number; b: number }; start: number; t: number; brushMoved: boolean };
/** The colours of each kind of series (lookCss, categoryCss), each with the gap colour last. */
type Palettes = { readonly place: string[]; readonly category: string[] };
/** A change of colours under way: what was on screen (its tables, colours, shape and lines), fading out. */
type Recolor = {
  from: Map<AnySeries, Uint8Array>;
  fromCss: Palettes;
  fromShape: Shape;
  fromClasses: Map<AnySeries, Uint8Array | null>;
  start: number;
  t: number;
};
/** A series' colours among the palettes. */
const cssIn = (p: Palettes, s: AnySeries): string[] => (isCategorical(s) ? p.category : p.place);
/** The colour of a byte (stepIn's) in a list: NONE is the list's last, its gap colour. */
const colorIn = (css: string[], c: number): string => css[c === NONE ? css.length - 1 : c];

/** How the scape moves, unless told otherwise. */
export type Motion = {
  /** the camera's glide to other periods */
  move: number;
  /** a new series: the last one fades out in the first third, then the new one fades in */
  swap: number;
  /** a new look or new places: the new colours over the old */
  recolor: number;
  /** the first sight: the triangle filling in from the top row down */
  fill: number;
  /** how far below its place a new series' triangle starts, in CSS pixels */
  drop: number;
  /** marks on the edge coming up, following the pointer and going back: about how long after it they are there */
  marks?: number;
};
export const MOTION: Required<Motion> = { move: 760, swap: 440, recolor: 420, fill: 1400, drop: 10, marks: 120 };
const PAD = 9; // the timeline's inset at each end, so a handle at the very end is whole
const LEAST = 2; // the least of the timeline shown clear of the shades (CSS px), however few periods are chosen
/** How far outside the triangle the pointer still points at its edge (CSS px), unless told otherwise. */
export const REACH = 40;
/** How far past its border the pointer goes before the stretch pointed at lets go (CSS px), unless told otherwise. */
export const HOLD = 3;
const HOLD_MS = 350; // a finger held this long without moving points, and then slides
const HOLD_SLOP = 8;
const FINGER = 28; // on touch, the room the finger covers around its point, which the tip stays clear of
// how many periods apart labels go: the first of these that leaves room
const EVERY = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
const ROWS = [1, 5, 10, 20, 25, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 2000, 5000];
/** How strongly the rows under a cut are drawn (0 to 1), unless --elnascape-below-depth says otherwise. */
const BELOW_DEPTH = 0.12;
const GRIP_GAP = 5; // between the triangle's right side and the depth's handle

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** A share from 0 to 1 written in CSS, else the fallback. */
const share = (css: string, fallback: number) => {
  const v = parseFloat(css);
  return Number.isFinite(v) ? clamp(v) : fallback;
};
/** A length in CSS pixels written in CSS ('1px', '1.5'), at least 0, else the fallback. */
const lengthPx = (css: string, fallback: number) => {
  const v = parseFloat(css);
  return Number.isFinite(v) ? Math.max(0, v) : fallback;
};
/** A share from 0 to 1 written in CSS, else null (unset, or a word such as 'auto'). */
const shareOrNull = (css: string): number | null => {
  const v = parseFloat(css);
  return Number.isFinite(v) ? clamp(v) : null;
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

const DEFAULT_LABELS: Labels = {
  period: (p) => String(p),
  tick: (p) => String(p),
  row: (n, whole) => (n === 1 ? '1 period' : whole ? `all ${n}` : `${n} periods`),
  first: 'First period shown',
  last: 'Last period shown',
  range: 'Periods shown',
  depth: 'Longest stretch shown',
  name: (s) => (s.name ? `${s.name}: every stretch of its periods` : 'Every stretch of the periods'),
  kind: 'scape',
};

/**
 * Labels at xs (in order), each kept `lo` to `hi` (an end's label pinned inside the edge); a label the
 * pinning moved that would come within `gap` of its neighbour is left out (null), so that two never run together.
 */
function spaced(xs: number[], lo: number, hi: number, gap: number): (number | null)[] {
  const at = xs.map((x) => clamp(x, lo, hi));
  return at.map((x, i) => {
    if (x === xs[i]) return x;
    const prev = at[i - 1];
    const next = at[i + 1];
    return (prev !== undefined && Math.abs(x - prev) < gap) || (next !== undefined && Math.abs(next - x) < gap) ? null : x;
  });
}

/**
 * A scape in `target`: one element, in which the timeline and the triangle are made one above the
 * other, or two, `{ timeline, triangle }`, for a host that places them apart (the funnel is then drawn
 * only where the timeline sits right above the triangle). The host's own children of those elements
 * stay, after the scape's.
 */
export function createScape(target: HTMLElement | { timeline: HTMLElement; triangle: HTMLElement }, series: AnySeries, init: ScapeOptions = {}): Scape {
  let opt: ScapeOptions = { ...init };
  let labels: Labels = { ...DEFAULT_LABELS, ...opt.labels };
  const made: HTMLElement[] = [];
  let tl: HTMLElement;
  let st: HTMLElement;
  if (target instanceof HTMLElement) {
    tl = document.createElement('div');
    st = document.createElement('div');
    target.append(tl, st);
    made.push(tl, st);
  } else {
    tl = target.timeline;
    st = target.triangle;
  }
  // The boxes' classes (a host may have written them in its markup already, to keep their room before
  // the script: style.css), and the ones the scape sets as it goes; on destroy, those it added go.
  const boxClasses: [HTMLElement, string[]][] = [
    [tl, ['elnascape', 'elnascape-timeline', 'is-mounted', 'is-whole', 'is-tickless', 'is-sliding', 'is-sizing']],
    [st, ['elnascape', 'elnascape-stage', 'is-mounted', 'is-pointing', 'is-row']],
  ];
  const hostClasses = boxClasses.map(([el, cls]) => cls.filter((c) => el.classList.contains(c)));
  for (const [el, cls] of boxClasses) el.classList.add(...cls.slice(0, 3));

  // ---------------------------------------------------------------- elements
  const strip = make('canvas', 'elnascape-strip', { 'aria-hidden': 'true' });
  const dimA = make('div', 'elnascape-dim elnascape-dim--a', { 'aria-hidden': 'true' });
  const dimB = make('div', 'elnascape-dim elnascape-dim--b', { 'aria-hidden': 'true' });
  const band = make('div', 'elnascape-band', { role: 'slider', tabindex: '-1' });
  const handleA = make('button', 'elnascape-handle elnascape-handle--a', { type: 'button', role: 'slider' });
  const handleB = make('button', 'elnascape-handle elnascape-handle--b', { type: 'button', role: 'slider' });
  const tagA = make('p', 'elnascape-tag elnascape-tag--a', { 'aria-hidden': 'true' });
  const tagB = make('p', 'elnascape-tag elnascape-tag--b', { 'aria-hidden': 'true' });
  const mark = make('div', 'elnascape-mark', { 'aria-hidden': 'true' }, true);
  const ghost = make('div', 'elnascape-ghost', { 'aria-hidden': 'true' }, true);
  const tagGhost = make('p', 'elnascape-tag elnascape-tag--ghost', { 'aria-hidden': 'true' }, true);
  tl.prepend(strip, dimA, dimB, band, handleA, handleB, tagA, tagB, mark, ghost, tagGhost);
  const tri = make('canvas', 'elnascape-triangle', { tabindex: '0', role: 'application' });
  const over = make('canvas', 'elnascape-overlay', { 'aria-hidden': 'true' });
  // the depth's handle, on the triangle's right side where its rows are cut, and its value beside it
  const grip = make('button', 'elnascape-depth', { type: 'button', role: 'slider', 'aria-orientation': 'vertical' }, true);
  const gripTag = make('p', 'elnascape-depth-tag', { 'aria-hidden': 'true' }, true);
  st.prepend(tri, over, grip, gripTag);
  // What the canvases draw as CSS styles it: hidden stand-ins for the labels, read for their font and
  // colour (readTheme), so that a host styles the canvas's words as it styles anything else.
  const labelPeriod = make('span', 'elnascape-label elnascape-label--period', { 'aria-hidden': 'true' }, true);
  const labelRow = make('span', 'elnascape-label elnascape-label--row', { 'aria-hidden': 'true' }, true);
  const labelTick = make('span', 'elnascape-label elnascape-label--tick', { 'aria-hidden': 'true' }, true);
  st.append(labelPeriod, labelRow);
  tl.append(labelTick);
  const ours: Element[] = [strip, dimA, dimB, band, handleA, handleB, tagA, tagB, mark, ghost, tagGhost, tri, over, grip, gripTag, labelPeriod, labelRow, labelTick];
  const tctx = tri.getContext('2d')!;
  const octx = over.getContext('2d')!;
  const sctx = strip.getContext('2d')!;

  // ---------------------------------------------------------------- events
  type Listener = (e: ScapeEvents[keyof ScapeEvents]) => void;
  const listeners = new Map<keyof ScapeEvents, Set<Listener>>();
  function emit<K extends keyof ScapeEvents>(type: K, e: ScapeEvents[K]): void {
    if (type === 'tip') opt.tip?.show(e as ScapeEvents['tip']);
    if (type === 'tiphide') opt.tip?.hide((e as ScapeEvents['tiphide']).delay);
    for (const f of listeners.get(type) ?? []) f(e);
  }
  let tipOn = false;
  function showTip(c: ICell, via: Via, x: number, y: number, gap: number, around?: Box, hint?: 'tap'): void {
    tipOn = true;
    const top = around ? y : withMarks({ top: y, bottom: y, left: x, right: x }).top;
    emit('tip', { cell: { a: c.y, b: c.y + c.k }, via, x, y, gap, around, above: top < y ? top : undefined, hint });
  }
  function hideTip(delay = 0): void {
    if (!tipOn) return;
    tipOn = delay > 0;
    emit('tiphide', { delay });
  }

  // ---------------------------------------------------------------- colours and theme
  let look: Look = opt.look ?? DEFAULT_LOOK;
  let palettes: Palettes = { place: [], category: [] };
  /**
   * What the canvases draw with, read from CSS (style.css and the host's own rules): the ink of
   * rings and guides, the page behind (halos), the axis (ticks, the funnel's sides),
   * the line around the triangle, the funnel's fill, the marks' dots, and the three kinds of label.
   */
  const label = (color: string): TextStyle => ({ font: '11px sans-serif', color });
  let paint = {
    ink: '#000',
    surface: '#fff',
    axis: '#bbb',
    edge: '#bbb',
    funnel: 'rgb(0 0 0 / 0.06)',
    markFill: '#fff',
    markStroke: '#000',
    shapeFill: '#000',
    shapeStroke: '#fff',
    shapeStrokeWidth: 1,
    markLine: '#666',
    period: label('#666'),
    row: label('#666'),
    tick: label('#666'),
    belowDepth: BELOW_DEPTH,
    belowDepthLabels: null as number | null,
    lines: '#fff',
    linesWidth: 1,
  };
  let pageTheme: Theme = 'light';
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const forcedQuery = forcedColors();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Light or dark: as told, or ('auto') by the page behind the scape (--elnascape-surface), else the reader's system. */
  const theme = (): Theme => (opt.theme && opt.theme !== 'auto' ? opt.theme : pageTheme);
  const reduced = (): boolean => {
    const r = opt.reducedMotion;
    return typeof r === 'function' ? r() : (r ?? motionQuery.matches);
  };
  const motion = (): Required<Motion> => ({ ...MOTION, ...opt.motion });
  const aspect = () => opt.aspect ?? ASPECT;
  /** The look's colours for each kind of series, each with its gap colour last, as CSS. */
  function readPalette(): void {
    palettes = { place: lookCss(look, theme()), category: categoryCss(look, theme()) };
  }
  function readTheme(): void {
    const css = getComputedStyle(st);
    const styled = css.getPropertyValue('--_ink').trim() !== '';
    const c = (name: string, fallback: string) => (styled ? resolveColor(st, `var(${name})`, fallback) : fallback);
    const surface = c('--_surface', '#ffffff');
    const lum = luminance(surface);
    pageTheme = lum === null ? (darkQuery.matches ? 'dark' : 'light') : lum < 0.18 ? 'dark' : 'light';
    const th = theme();
    for (const el of [tl, st]) el.dataset.elnascapeTheme = th;
    readPalette();
    paint = {
      ink: c('--_ink', th === 'dark' ? '#eeeeee' : '#111111'),
      surface,
      axis: c('--_axis', '#bbbbbb'),
      edge: c('--_edge', '#bbbbbb'),
      funnel: c('--_funnel', 'rgb(128 128 128 / 0.1)'),
      markFill: c('--_mark-fill', surface),
      markStroke: c('--_mark-stroke', th === 'dark' ? '#eeeeee' : '#111111'),
      shapeFill: c('--_shape-fill', th === 'dark' ? '#eeeeee' : '#111111'),
      shapeStroke: c('--_shape-stroke', surface),
      shapeStrokeWidth: styled ? lengthPx(css.getPropertyValue('--_shape-stroke-width'), 1) : 1,
      markLine: c('--_mark-line', '#777777'),
      period: textStyleOf(labelPeriod),
      row: textStyleOf(labelRow),
      tick: textStyleOf(labelTick),
      belowDepth: styled ? share(css.getPropertyValue('--_below-depth'), BELOW_DEPTH) : BELOW_DEPTH,
      // (unset, 'auto': the package's own, from the rows' strength)
      belowDepthLabels: styled ? shareOrNull(css.getPropertyValue('--_below-depth-labels')) : null,
      lines: c('--_lines', surface),
      linesWidth: styled ? lengthPx(css.getPropertyValue('--_lines-width'), 1) : 1,
    };
  }

  /** Each series' cells as bytes (stepsFor): colour steps of a place series, a category and its strength of a category series; NONE where none. */
  let steps = new Map<AnySeries, Uint8Array>();
  function stepsOf(s: AnySeries): Uint8Array {
    let t = steps.get(s);
    if (!t) steps.set(s, (t = stepsFor(s, look)));
    return t;
  }
  /** Each series' cells' classes for the look's lines (lineClasses), or null where it draws none. */
  let classes = new Map<AnySeries, Uint8Array | null>();
  function classesOf(s: AnySeries): Uint8Array | null {
    let t = classes.get(s);
    if (t === undefined) classes.set(s, (t = lineClasses(s, look, isCategorical(s) ? stepsOf(s) : undefined)));
    return t;
  }
  /** The byte of the stretch of k + 1 periods from y in a table (NONE for one with none; colorIn gives its colour), or -1 outside the series. */
  function stepIn(table: Map<AnySeries, Uint8Array>, s: AnySeries, y: number, k: number): number {
    const t = table.get(s);
    const len = lengthOf(s);
    const i = y - s.first;
    if (!t || i < 0 || k < 0 || i + k >= len) return -1;
    return t[cellIndex(len, i, k)];
  }
  function stepAt(s: AnySeries, y: number, k: number): number {
    stepsOf(s);
    return stepIn(steps, s, y, k);
  }
  const marksCache = new WeakMap<AnySeries, number[]>();
  function marksOf(s: AnySeries): number[] {
    let m = marksCache.get(s);
    if (!m) marksCache.set(s, (m = markedPeriods(s).filter((p) => p >= s.first && p <= s.last)));
    return m;
  }

  // ---------------------------------------------------------------- state
  let cur = series;
  let swap: Swap | null = null;
  let sel = { a: cur.first, b: cur.last };
  let lastSel = { a: NaN, b: NaN };
  let view: View = { a: sel.a, b: sel.b + 1 };
  let move: { from: View; to: View; start: number; cause: Cause; step: boolean } | null = null;
  let fill = reduced() || opt.fillIn === false ? 1 : 0;
  let fillStart = -1;
  let hover: ICell | null = null;
  let stripHover: number | null = null;
  let cursor: ICell | null = null;
  let touchPick: ICell | null = null;
  let scrub: { id: number; x: number } | null = null; // a finger held and sliding, and where
  let recolor: Recolor | null = null;
  // The depth: the longest stretch shown (Infinity: every row), and the cut drawn, in rows (fractions
  // while it glides); the rows shown are the fewer of it and the periods on screen (rowsShown).
  let depth = Infinity;
  let depthNow = Infinity;
  let depthMove: { from: number; to: number; start: number } | null = null;
  // The rows' labels drawn (where a click cuts the rows), in the stage's pixels, and the one the mouse is on.
  let rowLabels: { length: number; left: number; right: number; y: number }[] = [];
  let rowHover: number | null = null;
  let destroyed = false;

  // Sizes in CSS pixels: the stage's width, the triangle's width, height and left edge, the band above
  // the triangle (the funnel and the period labels), the timeline's width and its left edge in the
  // stage's pixels (where the funnel starts).
  let W = 0;
  let TW = 0;
  let H = 0;
  let X0 = 0;
  let TOP = bandAbove(true);
  let BW = 0;
  let TLX = 0;
  let funnelOn = true;
  let dpr = 1;
  let BAND = 20;
  let HW = 14; // a handle's width, as CSS makes it

  const len = () => lengthOf(cur);
  /** Whether every period is chosen. */
  const isAll = () => sel.a === cur.first && sel.b === cur.last;
  /** x on a series' timeline of the start of period y; bx: on the timeline shown */
  const bxOf = (s: AnySeries, y: number) => PAD + ((y - s.first) / lengthOf(s)) * (BW - 2 * PAD);
  const bx = (y: number) => bxOf(cur, y);
  const yearAt = (x: number) => cur.first + ((x - PAD) / (BW - 2 * PAD)) * len();
  /** The rows shown of the periods v: down to the cut, and no further than the triangle goes. */
  const rowsShown = (v: View = view) => Math.min(depthNow, v.b - v.a);
  /** How strongly row k is drawn when d rows are shown: in full above the cut, faint under it, between while the cut glides. */
  const rowWeight = (k: number, d: number) => depthWeight(k, d, paint.belowDepth);
  /** Row k's label: under the cut, as strong as --elnascape-below-depth-labels says (by default half, where the rows there are drawn at all). */
  const labelWeight = (k: number, d: number) => depthWeight(k, d, labelUnder(paint.belowDepth, paint.belowDepthLabels));
  /** The longest stretch (its k) the reader may point at or step to: inside the periods chosen, above the cut. */
  const deepest = () => Math.min(sel.b - sel.a, depth - 1);

  // ---------------------------------------------------------------- layout

  function sizeCanvas(c: HTMLCanvasElement, w: number, h: number): void {
    // (set only when it changes: setting a canvas's size, even to the same, wipes it)
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
  }
  const layoutKey = () => [W, TW, H, X0, TOP, BW, TLX, HW, dpr, funnelOn, tri.width, tri.height, strip.width, strip.height].join();

  function doLayout(): boolean {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    BW = tl.clientWidth;
    W = st.clientWidth;
    const tr = tl.getBoundingClientRect();
    const sr = st.getBoundingClientRect();
    funnelOn =
      opt.funnel === 'auto' || opt.funnel === undefined
        ? tr.width > 0 && tr.bottom <= sr.top + 1 && tr.left < sr.right && tr.right > sr.left
        : opt.funnel;
    TLX = tr.left - sr.left;
    TOP = bandAbove(funnelOn, opt.marks);
    tl.classList.toggle('is-tickless', opt.ticks === false);
    if (!W) return false;
    const inset = opt.inset ?? 0;
    const maxW = (opt.maxHeight ?? Infinity) / aspect();
    if (opt.align === 'start') {
      TW = Math.max(0, Math.min(W - inset, maxW));
      X0 = inset;
    } else {
      TW = Math.max(0, Math.min(W - 2 * inset, maxW));
      X0 = (W - TW) / 2;
    }
    H = TW * aspect();
    // the timeline's band of colour, as tall as its CSS makes the shades over it
    BAND = dimA.offsetHeight || 20;
    HW = handleA.offsetWidth || 14;
    const h = TOP + H + BOTTOM;
    for (const c of [tri, over]) {
      sizeCanvas(c, Math.round(W * dpr), Math.round(h * dpr));
      c.style.height = `${h}px`;
    }
    st.style.height = `${h}px`;
    sizeCanvas(strip, Math.round(strip.clientWidth * dpr), Math.round(strip.clientHeight * dpr));
    return true;
  }
  /**
   * Lay out again, and draw what that changed: at once if the layout changed (a canvas given a new
   * size is wiped, and a frame painted before the next one draws it would show it blank), at the
   * next frame if only what is drawn did (`force`: the theme or the font).
   */
  function relayout(force = false): void {
    const was = layoutKey();
    doLayout();
    if (layoutKey() !== was) {
      drawNow();
      if (onEdge()) schedule(false); // (marks come up by a pointer at rest, on an edge of another size)
    } else if (force) schedule();
  }

  // ---------------------------------------------------------------- drawing

  /** How far a change of series has come: the going one's alpha, the new one's, and its drop. */
  function swapAlphas(): { out: number; into: number; drop: number } {
    if (!swap) return { out: 0, into: 1, drop: 0 };
    const into = easeOut(clamp((swap.t - 0.25) / 0.75));
    return { out: 1 - easeOut(clamp(swap.t / 0.35)), into, drop: (1 - into) * motion().drop };
  }

  function drawTriangle(): void {
    const ctx = tctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, tri.width, tri.height);
    if (!W) return;
    // (marks on the edge, and the periods' labels over them, are the overlay's: drawStanding)
    const edge = onEdge();
    if (!swap) {
      drawFunnel(cur, view, 1);
      if (!edge) drawPeriods(tctx, view, 1);
      if (recolor) {
        // a new look or new places: the new colours over the old, coming up to full
        drawCells(cur, view, 1, 0, recolor);
        drawCells(cur, view, easeInOut(recolor.t), 0);
      } else drawCells(cur, view, 1, 0);
      drawEdge(view, fill, 0);
      if (!edge) drawMarks(cur, view, 1, 0);
      drawRows(view, sel, 1);
      return;
    }
    // A change of series: the last fades out where it was, then the new one fades in, settling a few
    // pixels into place. What the two share (the periods along the top, the funnel) stays.
    const { out, into, drop } = swapAlphas();
    const w = swap;
    const sameView = w.view.a === view.a && w.view.b === view.b;
    const sameFunnel = Math.abs(bxOf(w.from, w.view.a) - bx(view.a)) < 0.5 && Math.abs(bxOf(w.from, w.view.b) - bx(view.b)) < 0.5;
    if (sameFunnel) drawFunnel(cur, view, 1);
    else {
      drawFunnel(w.from, w.view, out);
      drawFunnel(cur, view, into);
    }
    if (!edge) {
      if (sameView) drawPeriods(tctx, view, 1);
      else {
        drawPeriods(tctx, w.view, out);
        drawPeriods(tctx, view, into);
      }
    }
    drawCells(w.from, w.view, out, 0);
    drawCells(cur, view, into, drop);
    if (sameView) drawEdge(view, 1, 0);
    else {
      drawEdge(w.view, out, 0);
      drawEdge(view, into, drop);
    }
    if (!edge) {
      drawMarks(w.from, w.view, out, 0);
      drawMarks(cur, view, into, drop);
    }
    if (sameView && w.sel.a === sel.a && w.sel.b === sel.b) drawRows(view, sel, 1);
    else {
      drawRows(w.view, w.sel, out);
      drawRows(view, sel, into);
    }
  }

  /** The funnel: from the periods chosen on a series' timeline to the triangle's top edge. */
  function drawFunnel(s: AnySeries, v: View, alpha: number): void {
    if (!funnelOn || alpha <= 0) return;
    const ctx = tctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = alpha;
    const fa = TLX + bxOf(s, v.a);
    const fb = TLX + bxOf(s, v.b);
    ctx.beginPath();
    ctx.moveTo(fa, 0);
    ctx.lineTo(fb, 0);
    ctx.lineTo(X0 + TW, TOP);
    ctx.lineTo(X0, TOP);
    ctx.closePath();
    ctx.fillStyle = paint.funnel;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fa, 0);
    ctx.lineTo(X0, TOP);
    ctx.moveTo(fb, 0);
    ctx.lineTo(X0 + TW, TOP);
    ctx.strokeStyle = paint.axis;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** How period labels go over columns `room` wide: the label, and how many periods apart. */
  function periodLabelling(ctx: CanvasRenderingContext2D, room: number, first: number, last: number): { label: (y: number) => string; every: number; need: number } {
    const label = (y: number) => labels.period(y, room);
    const need = labels.periodSpacing
      ? labels.periodSpacing(room)
      : Math.ceil(Math.max(ctx.measureText(label(first)).width, ctx.measureText(label(last)).width)) + 14;
    const every = EVERY.find((e) => e * room >= need) ?? EVERY[EVERY.length - 1];
    return { label, every, need };
  }

  /**
   * Period labels along the top, over the middle of each column: as many as fit. `marks`: of a series
   * whose marks stand on the edge, those there now: the labels are over them, and make way where one
   * has come up.
   */
  function drawPeriods(ctx: CanvasRenderingContext2D, v: View, alpha: number, marks: readonly Standing[] | null = null): void {
    if (alpha <= 0) return;
    const f = marks ? edgeFrame(v) : null;
    const up = 6 + (f ? restHeight(f.cw, markSizes(opt.marks)) : 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = TW / (v.b - v.a);
    ctx.font = paint.period.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const { label, every, need } = periodLabelling(ctx, cw, Math.floor(v.a), Math.ceil(v.b) - 1);
    ctx.fillStyle = paint.period.color;
    const ys: number[] = [];
    for (let y = Math.floor(v.a); y < v.b; y++) if (y % every === 0 && Math.min(y + 1 - v.a, v.b - y) > 0) ys.push(y);
    // pinned inside the stage's edges, and left out where the pinning would run two together
    const placed = spaced(ys.map((y) => X0 + (y - v.a + 0.5) * cw), 20, W - 20, need - 4);
    ys.forEach((y, i) => {
      const x = placed[i];
      if (x === null) return;
      const text = label(y);
      ctx.globalAlpha = alpha * clamp(Math.min(y + 1 - v.a, v.b - y)) * (f && marks ? labelStrength(x, ctx.measureText(text).width, up, marks, f) : 1);
      ctx.fillText(text, x, TOP - up);
    });
    ctx.globalAlpha = 1;
  }

  function drawCells(s: AnySeries, v: View, alpha: number, drop: number, from?: Recolor): void {
    if (alpha <= 0) return;
    const shape = from ? from.fromShape : look.shape;
    // small cells, pixel by pixel (their lines too)
    if (byPixels(TW / (v.b - v.a), shape, opt.pixelCells)) return drawCellPixels(s, v, alpha, drop, shape, from);
    if (shape === 'diamonds') drawDiamonds(s, v, alpha, drop, from);
    else if (shape === 'hexagons') drawHexagons(s, v, alpha, drop, from);
    else drawBricks(s, v, alpha, drop, from);
    drawLines(s, v, alpha, drop, shape, from ? from.fromClasses.get(s) : classesOf(s));
  }

  /**
   * The look's lines between stretches that differ (lines.ts), over a series' cells and as they are
   * drawn: each row's as strongly as its cells (filling in, under a cut), only between stretches
   * wholly in the frame (a camera moving draws those half out of it faint, and no line beside them).
   * Bricks' lines are on the pixels their edges are rounded to. The canvas's caps and joins are put
   * back after (until 0.10.1 they stayed round, and every stroke after them took them: the marks'
   * rings, the funnel's sides, the line under a cut, as soon as a look had drawn lines).
   */
  function drawLines(s: AnySeries, v: View, alpha: number, drop: number, shape: Shape, cls: Uint8Array | null | undefined): void {
    if (!cls || alpha <= 0 || !(paint.linesWidth > 0)) return;
    const ctx = tctx;
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const top = TOP + drop;
    const rows = Math.ceil(m) + 1;
    const front = fill * (rows + 6);
    const d = rowsShown(v);
    const len = lengthOf(s);
    const classAt = (y: number, k: number): number => {
      const i = y - s.first;
      if (i < 0 || k < 0 || i + k >= len || y < v.a - 1e-9 || y + k + 1 > v.b + 1e-9) return -1;
      return cls[cellIndex(len, i, k)];
    };
    const byRow = lineSegments(shape, Math.floor(v.a), Math.ceil(v.b), rows, classAt);
    const bricks = shape === 'bricks';
    const width = bricks ? Math.max(1, Math.round(paint.linesWidth * dpr)) : paint.linesWidth * dpr;
    const half = bricks && width % 2 ? 0.5 : 0;
    const x = bricks ? (key: number) => Math.round((X0 + (key / 2 - v.a) * cw) * dpr) + half : (key: number) => (X0 + (key / 2 - v.a) * cw) * dpr;
    const y = bricks ? (row: number) => Math.round((top + row * ch) * dpr) + half : (row: number) => (top + row * ch) * dpr;
    const { lineCap, lineJoin } = ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = paint.lines;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < byRow.length; k++) {
      const rowAlpha = clamp((front - k) / 6) * rowWeight(k, d);
      if (rowAlpha <= 0) break;
      if (!byRow[k].length) continue;
      ctx.beginPath();
      for (const [p, q] of byRow[k]) {
        ctx.moveTo(x(p[0]), y(p[1]));
        ctx.lineTo(x(q[0]), y(q[1]));
      }
      ctx.globalAlpha = alpha * rowAlpha;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = lineCap;
    ctx.lineJoin = lineJoin;
  }

  /**
   * A series' bricks, row by row, `drop` CSS pixels below their place, in the colours of the look (or
   * of an earlier one, `from`, while the new fades in). A brick half out of the frame (the camera is
   * moving) is drawn faint. Edges are in half-bricks (2y + k for the brick of k + 1 periods from y),
   * each rounded once, so neighbours share an edge to the pixel.
   */
  function drawBricks(s: AnySeries, v: View, alpha: number, drop: number, from?: Recolor): void {
    const ctx = tctx;
    const css = cssIn(from ? from.fromCss : palettes, s);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const edge = (key: number) => Math.round((X0 + (key / 2 - v.a) * cw) * dpr);
    const gap = cw >= 16 ? Math.max(1, Math.round(dpr * (cw >= 40 ? 2 : 1))) : 0;
    const rows = Math.ceil(m) + 1;
    const front = fill * (rows + 6);
    const top = TOP + drop;
    const d = rowsShown(v);
    for (let k = 0; k < rows; k++) {
      const rowAlpha = clamp((front - k) / 6) * rowWeight(k, d);
      if (rowAlpha <= 0) break;
      const y0 = Math.round((top + k * ch) * dpr);
      const y1 = Math.round((top + (k + 1) * ch) * dpr);
      if (y0 > tri.height) break;
      for (let y = Math.floor(v.a); y + k < Math.ceil(v.b); y++) {
        const inside = Math.min(y + 1 - v.a, v.b - (y + k));
        if (inside <= 0) continue;
        const c = from ? stepIn(from.from, s, y, k) : stepAt(s, y, k);
        if (c < 0) continue;
        const x0 = edge(2 * y + k);
        const x1 = edge(2 * y + k + 2);
        ctx.globalAlpha = alpha * rowAlpha * Math.min(1, inside);
        ctx.fillStyle = colorIn(css, c);
        ctx.fillRect(x0 + (gap >> 1), y0 + (gap >> 1), x1 - x0 - gap, y1 - y0 - gap);
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Diamonds: the grid of first period by last period turned 45 degrees, each stretch a diamond and
   * the single periods the half-diamonds along the top. One transform takes a cell's square in that
   * grid to its diamond on the screen; the cells of one colour are filled as one path, so a seam shows
   * only where two colours meet.
   */
  function drawDiamonds(s: AnySeries, v: View, alpha: number, drop: number, from?: Recolor): void {
    const ctx = tctx;
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const top = TOP + drop;
    const rows = Math.ceil(m) + 1;
    const front = fill * (rows + 6);
    const css = cssIn(from ? from.fromCss : palettes, s);
    const base = Math.floor(v.a); // periods counted from here, to keep the numbers small
    const d = rowsShown(v);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(0, top, W, H + BOTTOM); // the top row's upper halves stay above the edge, unseen
    ctx.clip();
    ctx.setTransform((dpr * cw) / 2, -dpr * ch, (dpr * cw) / 2, dpr * ch, dpr * (X0 - cw * (v.a - base)), dpr * top);
    const batches = new Map<number, Path2D>();
    // the rows under the cut, whole: one path a colour too, drawn faint
    const faint = new Map<number, Path2D>();
    for (let k = 0; k < rows; k++) {
      const weight = rowWeight(k, d);
      const rowAlpha = clamp((front - k) / 6) * weight;
      if (rowAlpha <= 0) break;
      const under = weight < 1 && weight === paint.belowDepth;
      for (let y = base; y + k < Math.ceil(v.b); y++) {
        const inside = Math.min(y + 1 - v.a, v.b - (y + k));
        if (inside <= 0) continue;
        const c = from ? stepIn(from.from, s, y, k) : stepAt(s, y, k);
        if (c < 0) continue;
        const a = rowAlpha * Math.min(1, inside);
        if (a >= 1 || (under && a === weight)) {
          const to = a >= 1 ? batches : faint;
          let p = to.get(c);
          if (!p) to.set(c, (p = new Path2D()));
          p.rect(y - base, y + k - base, 1, 1);
        } else {
          ctx.globalAlpha = alpha * a;
          ctx.fillStyle = colorIn(css, c);
          ctx.fillRect(y - base, y + k - base, 1, 1);
        }
      }
    }
    ctx.globalAlpha = alpha;
    for (const [c, p] of batches) {
      ctx.fillStyle = colorIn(css, c);
      ctx.fill(p);
    }
    ctx.globalAlpha = alpha * paint.belowDepth;
    for (const [c, p] of faint) {
      ctx.fillStyle = colorIn(css, c);
      ctx.fill(p);
    }
    ctx.restore();
  }

  /**
   * Hexagons (since 0.2.0): laid out as bricks, each one's corners hexagonCorners'; the top row's tops
   * cut off at the top edge, as the diamonds' are. A run of one colour along a row is one shape (its
   * tops a zigzag, its bottoms another), and the shapes of one colour one path, so a seam shows only
   * where two colours meet; the rows under a cut the same, faint; a stretch half out of the frame (a
   * camera moving) faint on its own.
   */
  function drawHexagons(s: AnySeries, v: View, alpha: number, drop: number, from?: Recolor): void {
    const ctx = tctx;
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const top = TOP + drop;
    const rows = Math.ceil(m) + 1;
    const front = fill * (rows + 6);
    const css = cssIn(from ? from.fromCss : palettes, s);
    const d = rowsShown(v);
    const T = HEX_SLANT;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(0, top, W, H + BOTTOM); // the top row's tops stay above the edge, unseen
    ctx.clip();
    const x = (key: number) => X0 + (key / 2 - v.a) * cw;
    /** The hexagons of row k from y0 to y1 (not included) as one shape. */
    const run = (p: Path2D, k: number, y0: number, y1: number) => {
      const yTop = top + (k - T) * ch;
      const yUp = top + k * ch;
      const yLow = top + (k + 1 - T) * ch;
      const yBot = top + (k + 1) * ch;
      const k0 = 2 * y0 + k;
      const k1 = 2 * y1 + k;
      p.moveTo(x(k0), yUp);
      for (let key = k0; key < k1; key += 2) {
        p.lineTo(x(key + 1), yTop);
        p.lineTo(x(key + 2), yUp);
      }
      p.lineTo(x(k1), yLow);
      for (let key = k1 - 2; key >= k0; key -= 2) {
        p.lineTo(x(key + 1), yBot);
        p.lineTo(x(key), yLow);
      }
      p.closePath();
    };
    const batches = new Map<number, Path2D>();
    const faint = new Map<number, Path2D>();
    const pathOf = (to: Map<number, Path2D>, c: number) => {
      let p = to.get(c);
      if (!p) to.set(c, (p = new Path2D()));
      return p;
    };
    for (let k = 0; k < rows; k++) {
      const weight = rowWeight(k, d);
      const rowAlpha = clamp((front - k) / 6) * weight;
      if (rowAlpha <= 0) break;
      const under = weight < 1 && weight === paint.belowDepth;
      // the run so far: its colour, where it starts, and which path it goes in
      let runC = -1;
      let runFrom = 0;
      let runTo: Map<number, Path2D> | null = null;
      const end = Math.ceil(v.b);
      const flush = (at: number) => {
        if (runTo) run(pathOf(runTo, runC), k, runFrom, at);
        runTo = null;
      };
      for (let yy = Math.floor(v.a); yy + k < end; yy++) {
        const inside = Math.min(yy + 1 - v.a, v.b - (yy + k));
        const c = inside <= 0 ? -1 : from ? stepIn(from.from, s, yy, k) : stepAt(s, yy, k);
        const a = rowAlpha * Math.min(1, inside);
        const to = c < 0 ? null : a >= 1 ? batches : under && a === weight ? faint : null;
        if (to && to === runTo && c === runC) continue;
        flush(yy);
        if (to) {
          runTo = to;
          runC = c;
          runFrom = yy;
        } else if (c >= 0) {
          const p = new Path2D();
          run(p, k, yy, yy + 1);
          ctx.globalAlpha = alpha * a;
          ctx.fillStyle = colorIn(css, c);
          ctx.fill(p);
        }
      }
      flush(end - k);
    }
    ctx.globalAlpha = alpha;
    for (const [c, p] of batches) {
      ctx.fillStyle = colorIn(css, c);
      ctx.fill(p);
    }
    ctx.globalAlpha = alpha * paint.belowDepth;
    for (const [c, p] of faint) {
      ctx.fillStyle = colorIn(css, c);
      ctx.fill(p);
    }
    ctx.restore();
  }

  /** The look's colours, packed for pixels (pixels.ts), by the list of them (Palettes'), and the lines' colour by its CSS. */
  const packed = new WeakMap<string[], Uint32Array>();
  const packedOf = (css: string[]): Uint32Array => {
    let p = packed.get(css);
    if (!p) packed.set(css, (p = packColors(css.map(rgbaOf))));
    return p;
  };
  let linesPacked: { css: string; color: number } | null = null;
  const packedLines = (): number => {
    if (linesPacked?.css !== paint.lines) linesPacked = { css: paint.lines, color: packRgba(...rgbaOf(paint.lines)) };
    return linesPacked.color;
  };
  /** A canvas the triangle's size, off the page, and its pixels: where small cells are drawn before they go on the triangle. */
  let pixelBuffer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; image: ImageData; px: Uint32Array } | null = null;
  function bufferOf(w: number, h: number): NonNullable<typeof pixelBuffer> | null {
    if (pixelBuffer && pixelBuffer.image.width === w && pixelBuffer.image.height === h) return pixelBuffer;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const image = ctx.createImageData(w, h);
    return (pixelBuffer = { canvas, ctx, image, px: new Uint32Array(image.data.buffer) });
  }

  /**
   * A series' cells where they are small (pixelCells), pixel by pixel (pixels.ts), and the look's lines
   * among them: as drawDiamonds and drawBricks draw them (each row as strongly, a stretch half out of
   * the frame faint, the diamonds cut off above the top edge and below the room under the foot), into
   * a canvas off the page, which goes on the triangle as strongly as `alpha`.
   */
  function drawCellPixels(s: AnySeries, v: View, alpha: number, drop: number, shape: Shape, from?: Recolor): void {
    const table = from ? from.from.get(s) : stepsOf(s);
    if (!table) return;
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const top = TOP + drop;
    const rows = Math.ceil(m) + 1;
    const front = fill * (rows + 6);
    const d = rowsShown(v);
    const strength = new Float32Array(rows);
    for (let k = 0; k < rows; k++) {
      const a = clamp((front - k) / 6) * rowWeight(k, d);
      if (a <= 0) break;
      strength[k] = a;
    }
    // whole rows of the canvas, from the top edge down (to the diamonds' clip, as drawDiamonds clips them)
    const y0 = Math.max(0, Math.floor(top * dpr));
    const y1 = shape !== 'bricks' ? Math.min(tri.height, Math.ceil((top + H + BOTTOM) * dpr)) : tri.height;
    const buf = bufferOf(tri.width, tri.height);
    if (!buf || y1 <= y0) return;
    const box = { x: 0, y: y0, width: tri.width, height: y1 - y0 };
    const cls = from ? from.fromClasses.get(s) : classesOf(s);
    const lines = cls && paint.linesWidth > 0 ? { classes: cls, color: packedLines(), width: paint.linesWidth * dpr } : null;
    const css = cssIn(from ? from.fromCss : palettes, s);
    drawPixels(buf.px.subarray(y0 * box.width), box, { shape, dpr, x0: X0, top, cw, ch, va: v.a, vb: v.b }, { first: s.first, length: lengthOf(s), table, colors: packedOf(css), rows: strength }, lines);
    buf.ctx.putImageData(buf.image, 0, 0, 0, y0, box.width, box.height);
    const ctx = tctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(buf.canvas, 0, y0, box.width, box.height, 0, y0, box.width, box.height);
    ctx.globalAlpha = 1;
  }

  /** The line around the triangle, in the axis colour: diamonds fill the triangle exactly; bricks its steps; hexagons its sawtooth. */
  function drawEdge(v: View, alpha: number, drop: number): void {
    if (alpha <= 0) return;
    const ctx = tctx;
    const m = v.b - v.a;
    const top = TOP + drop;
    const lw = Math.max(1, Math.round(dpr));
    const cw = TW / m;
    const ch = H / m;
    const half = lw % 2 ? 0.5 : 0; // an odd line on the pixel's middle, so that it stays sharp
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (look.shape !== 'bricks') strokeEdge(ctx, v, alpha, lw, (key) => (X0 + (key / 2 - v.a) * cw) * dpr, (k) => (top + k * ch) * dpr);
    else strokeEdge(ctx, v, alpha, lw, (key) => Math.round((X0 + (key / 2 - v.a) * cw) * dpr) + half, (k) => Math.round((top + k * ch) * dpr) + half);
    ctx.globalAlpha = 1;
  }

  /** The line around the triangle of the periods v; where its rows are cut, around the rows shown, and the rest of it faint. */
  function strokeEdge(ctx: CanvasRenderingContext2D, v: View, alpha: number, lw: number, x: (key: number) => number, y: (k: number) => number): void {
    const d = rowsShown(v);
    const cut = d < v.b - v.a;
    ctx.strokeStyle = paint.edge;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'miter';
    if (cut && paint.belowDepth > 0) {
      trace(ctx, outlineUnder(look.shape, v.a, v.b, d), x, y, false);
      ctx.globalAlpha = alpha * paint.belowDepth;
      ctx.stroke();
    }
    trace(ctx, outlineOf(look.shape, v.a, v.b, cut ? d : Infinity), x, y, true);
    ctx.globalAlpha = alpha;
    ctx.stroke();
  }

  /**
   * A path through points [key, row] (outlineOf, outlineUnder), by x(key) for an edge in half-bricks
   * and y(k) for the top of row k.
   */
  function trace(ctx: CanvasRenderingContext2D, points: [number, number][], x: (key: number) => number, y: (k: number) => number, closed: boolean): void {
    ctx.beginPath();
    ctx.moveTo(x(points[0][0]), y(points[0][1]));
    for (let i = 1; i < points.length; i++) ctx.lineTo(x(points[i][0]), y(points[i][1]));
    if (closed) ctx.closePath();
  }

  /** A marked period's dot: the page's colour ringed in ink, so it shows on every colour. */
  function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = paint.markFill;
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.5);
    ctx.strokeStyle = paint.markStroke;
    ctx.stroke();
  }

  /** The host's own shape for a mark, or null for the dot. */
  const ownShape = (): MarkShape | null => (opt.marks?.shape && opt.marks.shape !== 'dot' ? opt.marks.shape : null);
  /** Whether marks stand on the triangle's top edge. */
  const onEdge = (): boolean => opt.marks?.on === 'edge';
  let paths: { of: MarkShape; fill: Path2D | null; line: Path2D | null } | null = null;
  /**
   * A mark of the host's shape, its foot at (x, foot), `h` high: in ink, with a rim of the page's colour
   * so that it shows on every colour (the dot is the other way about).
   */
  function drawShape(ctx: CanvasRenderingContext2D, s: MarkShape, x: number, foot: number, h: number): void {
    if (!(h > 0 && s.foot > 0)) return;
    if (paths?.of !== s) paths = { of: s, fill: s.fill ? new Path2D(s.fill) : null, line: s.line ? new Path2D(s.line) : null };
    const { fill: filled, line } = paths;
    const scale = h / s.foot;
    const width = s.width ?? 1;
    ctx.save();
    ctx.translate(x, foot);
    ctx.scale(scale, scale);
    ctx.translate(-s.box / 2, -s.foot);
    if (paint.shapeStrokeWidth > 0) {
      const rim = (2 * paint.shapeStrokeWidth) / scale;
      ctx.strokeStyle = paint.shapeStroke;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = width + rim;
      if (line) ctx.stroke(line);
      ctx.lineWidth = rim;
      if (filled) ctx.stroke(filled);
      // (its own lines as an SVG's are by default, so that it is the host's own picture of it)
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
    }
    ctx.fillStyle = paint.shapeFill;
    ctx.strokeStyle = paint.shapeFill;
    ctx.lineWidth = width;
    if (line) ctx.stroke(line);
    if (filled) ctx.fill(filled);
    ctx.restore();
  }

  /** A dot (or the host's shape) in the middle of each marked period, on the triangle's top row. */
  function drawMarks(s: AnySeries, v: View, alpha: number, drop: number): void {
    const marks = marksOf(s);
    if (alpha <= 0 || !marks.length) return;
    const ctx = tctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const rowAlpha = clamp((fill * (Math.ceil(m) + 1 + 6)) / 6); // as the top row fills in
    const r = clamp(Math.min(cw, ch) * 0.2, 1.6, 4.5);
    const own = ownShape();
    const h = clamp(Math.min(cw, ch) * 0.7, 5, 15);
    // in a brick's middle, a third of the way down a half-diamond, or a cut hexagon's middle (each by
    // area: a cut hexagon is a box (1 - T) high over a triangle T high)
    const T = HEX_SLANT;
    const dy = look.shape === 'diamonds' ? ch / 3 : look.shape === 'hexagons' ? (((1 - T) ** 2 / 2 + (T / 2) * (1 - T + T / 3)) / (1 - T / 2)) * ch : ch / 2;
    for (const y of marks) {
      const inside = Math.min(y + 1 - v.a, v.b - y);
      if (inside <= 0) continue;
      ctx.globalAlpha = alpha * rowAlpha * Math.min(1, inside);
      const x = X0 + (y - v.a + 0.5) * cw;
      if (own) drawShape(ctx, own, x, TOP + drop + dy + h / 2, h);
      else dot(ctx, x, TOP + drop + dy, r);
    }
    ctx.globalAlpha = 1;
  }

  // Marks on the edge. How far each has come up and moved aside from where it stands at rest is kept
  // apart from that (`raised`), so that they ride along with the camera, and go back as it starts.

  const edgeMarks = new WeakMap<AnySeries, number[]>();
  /** A series' marked periods in order, none twice (edgeMarksIn: those wholly in a view, which alone stand by one another). */
  function edgeMarksOf(s: AnySeries): number[] {
    let m = edgeMarks.get(s);
    if (!m) edgeMarks.set(s, (m = [...new Set(marksOf(s))].sort((x, y) => x - y)));
    return m;
  }
  const edgeMarksIn = (s: AnySeries, v: View): number[] => edgeMarksOf(s).filter((p) => p >= v.a - 1e-9 && p + 1 <= v.b + 1e-9);
  /** The triangle's top edge, for marks to stand on (marks.ts); the canvas's sides a pixel in, for their rims. */
  function edgeFrame(v: View): EdgeFrame {
    const s = ownShape();
    return { x0: X0, width: TW, cw: TW / (v.b - v.a), va: v.a, left: 1, right: W - 1, ratio: s ? s.box / s.foot : 1.1 };
  }
  /** How far marks of each series have come up, by period: how far aside from their place at rest, and how much taller. */
  type Raised = Map<number, { dx: number; dh: number }>;
  const raised = new WeakMap<AnySeries, Raised>();
  /** The period the marks come up around, and how far (0 to 1), or null. */
  type Focus = { period: number; up: number };
  let focus: Focus | null = null;
  let raisedAt = 0; // when the marks last moved, while they do
  /** Where a pointer is along the stage, in its pixels: the mouse's, or a finger's that slides; null for the keys, a tap and the timeline. */
  function aimed(via: Via): number | null {
    const x = via === 'hold' ? scrub?.x : via === 'pointer' ? lastPointer?.x : undefined;
    return x === undefined ? null : x - tri.getBoundingClientRect().left;
  }
  /**
   * What the marks come up for: the period pointed at, or, with the pointer down in the rows, the one
   * over it (over a stretch's middle, by the keys), less and less with the depth (comeUp). Nothing
   * while the camera moves or a series changes, nor for a period outside those shown.
   */
  function focusNow(): Focus | null {
    const s = shown();
    if (!s || move || swap || fill < 1) return null;
    const { y, k } = s.c;
    if (y < sel.a || y + k > sel.b) return null;
    const m = view.b - view.a;
    const up = comeUp(k, H / m);
    if (up <= 0) return null;
    if (!k) return { period: y, up };
    const x = aimed(s.via);
    if (x === null) return { period: y + (k >> 1), up };
    const cw = TW / m;
    const at = (x - X0) / cw + view.a;
    // (held a little past its border, as a stretch is)
    const was = focus?.period;
    const hold = Math.min(opt.hold ?? HOLD, 0.45 * cw) / cw;
    if (was !== undefined && was >= y && was <= y + k && at >= was - hold && at < was + 1 + hold) return { period: was, up };
    return { period: clamp(Math.floor(at), y, y + k), up };
  }
  /** Whether what the marks come up for has changed since they last moved. */
  function refocused(): boolean {
    if (!onEdge()) return false;
    const f = focusNow();
    return f?.period !== focus?.period || f?.up !== focus?.up;
  }
  /** The marks of the series shown as they will stand: at rest, or come up around a period. */
  function standing(f: EdgeFrame, at: Focus | null): Standing[] {
    const sizes = markSizes(opt.marks);
    const periods = edgeMarksIn(cur, view);
    const rest = standAtRest(periods, f, sizes);
    if (!at) return rest;
    const up = standPointed(periods, f, sizes, at.period);
    return rest.map((m, i) => ({ ...m, x: m.x + (up[i].x - m.x) * at.up, h: m.h + (up[i].h - m.h) * at.up }));
  }
  /**
   * Move the marks on toward where they will stand: a share of the way each frame, all of them the same
   * share, so that those clear of one another where they were and where they are going are clear between
   * too. Whether they have further to go.
   */
  function raiseMarks(now: number): boolean {
    if (!onEdge() || !W) return false;
    focus = focusNow();
    const ms = reduced() ? 0 : motion().marks;
    const part = ms > 0 ? 1 - Math.exp((-3 * (raisedAt ? now - raisedAt : 1000 / 60)) / ms) : 1;
    let going = false;
    for (const s of swap ? [swap.from, cur] : [cur]) {
      const has: Raised = raised.get(s) ?? new Map();
      const to: Raised = new Map();
      if (s === cur && focus) {
        const f = edgeFrame(view);
        const rest = standing(f, null);
        standing(f, focus).forEach((m, i) => {
          if (m.x !== rest[i].x || m.h !== rest[i].h) to.set(m.period, { dx: m.x - rest[i].x, dh: m.h - rest[i].h });
        });
      }
      const next: Raised = new Map();
      for (const period of new Set([...has.keys(), ...to.keys()])) {
        const a = has.get(period) ?? { dx: 0, dh: 0 };
        const b = to.get(period) ?? { dx: 0, dh: 0 };
        const there = Math.abs(b.dx - a.dx) < 0.05 && Math.abs(b.dh - a.dh) < 0.05;
        const at = there || part >= 1 ? b : { dx: a.dx + (b.dx - a.dx) * part, dh: a.dh + (b.dh - a.dh) * part };
        if (at !== b) going = true;
        if (at.dx || at.dh) next.set(period, at);
      }
      raised.set(s, next);
    }
    raisedAt = going ? now : 0;
    return going;
  }
  /** A series' marks as they stand now. */
  function standingNow(s: AnySeries, v: View): Standing[] {
    const f = edgeFrame(v);
    const has = raised.get(s);
    const sizes = markSizes(opt.marks);
    const marks = standAtRest(edgeMarksIn(s, v), f, sizes).map((m) => {
      const r = has?.get(m.period);
      return r ? { ...m, x: m.x + r.dx, h: m.h + r.dh } : m;
    });
    // and those half out of the frame (the camera is moving), faint, going out over their own periods
    for (const p of edgeMarksOf(s)) {
      const inside = Math.min(p + 1 - v.a, v.b - p);
      if (inside <= 1e-9 || inside >= 1 - 1e-9) continue;
      const own = middleOf(f, p);
      marks.push({ period: p, own, rest: own, x: own, h: restHeight(f.cw, sizes) });
    }
    return marks;
  }

  /** The periods' labels and the marks on the edge: as drawTriangle draws them where marks are in the cells, each as strongly. */
  function drawStanding(): void {
    if (!W) return;
    const ctx = octx;
    const now = standingNow(cur, view);
    const any = marksOf(cur).length > 0; // (of a series with none, the labels are where they always were)
    if (!swap) {
      drawPeriods(ctx, view, 1, any ? now : null);
      drawOnEdge(ctx, now, view, 1, 0);
      return;
    }
    const { out, into, drop } = swapAlphas();
    const w = swap;
    const was = standingNow(w.from, w.view);
    const any0 = marksOf(w.from).length > 0;
    const sameView = w.view.a === view.a && w.view.b === view.b;
    if (sameView && any === any0) drawPeriods(ctx, view, 1, any ? [...was, ...now] : null);
    else {
      drawPeriods(ctx, w.view, out, any0 ? was : null);
      drawPeriods(ctx, view, into, any ? now : null);
    }
    drawOnEdge(ctx, was, w.view, out, 0);
    drawOnEdge(ctx, now, view, into, sameView ? 0 : drop); // (on the edge, wherever that is)
  }
  /** Marks on the edge: the lines of those moved aside first, then the marks, the tallest in front. */
  function drawOnEdge(ctx: CanvasRenderingContext2D, marks: readonly Standing[], v: View, alpha: number, drop: number): void {
    if (alpha <= 0 || !marks.length) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = v.b - v.a;
    const cw = TW / m;
    const top = TOP + drop;
    const strength = (s: Standing) => alpha * clamp((fill * (Math.ceil(m) + 1 + 6)) / 6) * Math.min(1, s.period + 1 - v.a, v.b - s.period);
    ctx.strokeStyle = paint.markLine;
    ctx.lineWidth = 1;
    for (const s of marks) {
      const lift = liftOf(s, cw);
      if (lift < 0.5) continue;
      ctx.globalAlpha = strength(s);
      ctx.beginPath();
      ctx.moveTo(s.x, top - 1 - lift);
      ctx.lineTo(s.own, top - 0.5);
      ctx.stroke();
    }
    const own = ownShape();
    for (const s of [...marks].sort((a, b) => a.h - b.h)) {
      ctx.globalAlpha = strength(s);
      const foot = top - 1 - liftOf(s, cw);
      if (own) drawShape(ctx, own, s.x, foot, s.h);
      else dot(ctx, s.x, foot - s.h / 2, s.h / 2.5); // (its ring is half its radius wide, half of that outside it)
    }
    ctx.globalAlpha = 1;
  }
  /** Where a tip's point belongs, `y` in the window: from over the edge marks stand on, at the edge, so that it is not over them. */
  function underMarks(y: number): number {
    if (!onEdge() || !marksOf(cur).length) return y;
    return Math.max(y, tri.getBoundingClientRect().top + TOP);
  }
  /** A box of the window's and the marks come up by it, for a tip to stay clear of. */
  function withMarks(box: Box): Box {
    const at = onEdge() ? focusNow() : null;
    if (!at) return box;
    const r = tri.getBoundingClientRect();
    const f = edgeFrame(view);
    const low = restHeight(f.cw, markSizes(opt.marks));
    const out = { ...box };
    for (const m of standing(f, at)) {
      if (m.h < low + 1) continue;
      const half = (m.h * f.ratio) / 2;
      out.top = Math.min(out.top, r.top + TOP - 2 - liftOf(m, f.cw) - m.h);
      out.left = Math.min(out.left, r.left + m.x - half);
      out.right = Math.max(out.right, r.left + m.x + half);
    }
    return out;
  }

  /** How long a stretch each row is, down the left side where there is room. */
  function drawRows(v: View, s: { a: number; b: number }, alpha: number): void {
    if (alpha <= 0) return;
    const ctx = tctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = v.b - v.a;
    const cw = TW / m;
    const ch = H / m;
    const front = fill * (Math.ceil(m) + 1 + 6);
    ctx.font = paint.row.font;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    let lastY = -1e9;
    // (the labels of the periods on screen are kept, for a click to cut the rows at)
    const keep = v === view;
    if (keep) rowLabels = [];
    const bottom = Math.round(m);
    const d = rowsShown(v);
    for (const L of rowsLabelled(s, bottom, d < m ? Math.round(d) : null, ch)) {
      const k = L - 1;
      // under the cut as strong as the host says (by default fainter, and not at all where the rows there aren't drawn)
      const weight = labelWeight(k, d);
      if (weight <= 0) continue;
      // a row of bricks by its middle; of diamonds by its corner on the edge; of hexagons by the middle of its upright side
      const yMid = TOP + (look.shape === 'diamonds' ? k : look.shape === 'hexagons' ? k + (1 - HEX_SLANT) / 2 : k + 0.5) * ch;
      const xEdge = X0 + (k / 2) * cw - 6;
      const text = labels.row(L, L === bottom, { a: s.a, b: s.b });
      const width = ctx.measureText(text).width;
      if (yMid - lastY < 15 || xEdge - 6 - width < 2) continue;
      ctx.globalAlpha = alpha * clamp((front - k) / 6) * weight;
      ctx.fillStyle = paint.row.color;
      ctx.fillText(text, xEdge - 6, yMid);
      ctx.fillStyle = paint.axis;
      ctx.fillRect(xEdge - 3, yMid - 0.5, 4, 1);
      lastY = yMid;
      // (its words, and not its mark by the edge, where the pointer runs along the side)
      if (keep) rowLabels.push({ length: L, left: xEdge - 9 - width, right: xEdge - 4, y: yMid });
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Which rows are labelled, by length, top down: the host's (`rows`), or the scape's own: ROWS, not
   * crowding the bottom row (within 3 rows) nor the cut's (within 3 rows or 15 pixels), and those two.
   */
  function rowsLabelled(s: { a: number; b: number }, bottom: number, cut: number | null, ch: number): number[] {
    const given = opt.rows;
    let list: readonly number[];
    if (given) list = typeof given === 'function' ? given({ a: s.a, b: s.b }, Number.isFinite(depth) ? depth : null) : given;
    else {
      const near = (r: number, to: number) => Math.abs(to - r) < 3 || Math.abs(to - r) * ch < 15;
      list = [...ROWS.filter((r) => r < bottom && bottom - r >= 3 && (cut === null || !near(r, cut))), ...(cut === null ? [] : [cut]), bottom];
    }
    return [...new Set(list.map(Math.round))].filter((L) => L >= 1 && L <= bottom).sort((x, y) => x - y);
  }

  function cellBox(c: ICell): { x: number; y: number; w: number; h: number; left: number; right: number } {
    const m = view.b - view.a;
    const cw = TW / m;
    const ch = H / m;
    const x = X0 + (c.y - view.a + c.k / 2) * cw;
    return { x, y: TOP + c.k * ch, w: cw, h: ch, left: X0 + (c.y - view.a) * cw, right: X0 + (c.y + c.k + 1 - view.a) * cw };
  }

  /** The keyboard's cursor, while the triangle has focus from the keyboard. */
  function keyCursor(): ICell | null {
    return cursor && document.activeElement === tri && tri.matches(':focus-visible') ? cursor : null;
  }
  /** The stretch to show: under the pointer, the keyboard's, a first tap's, or a period pointed at on the timeline. */
  function shown(): { c: ICell; via: Via } | null {
    if (hover) return { c: hover, via: scrub ? 'hold' : 'pointer' };
    const k = keyCursor();
    if (k) return { c: k, via: 'keyboard' };
    if (touchPick) return { c: touchPick, via: 'tap' };
    if (stripHover !== null) return { c: { y: stripHover, k: 0 }, via: 'timeline' };
    return null;
  }
  let lastPointed = '';
  /** Tell the host what is pointed at, when it changed. */
  function pointed(): void {
    const s = shown();
    const key = s ? `${s.c.y}/${s.c.k}/${s.via}` : '';
    if (key === lastPointed) return;
    lastPointed = key;
    emit('point', s ? { cell: { a: s.c.y, b: s.c.y + s.c.k }, via: s.via } : { cell: null, via: null });
  }

  /** The ring around a cell: the page's colour, then the ink, so that it shows on any colour; `top` is the triangle's top edge. */
  function ringCell(ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, top: number): void {
    const outline = () => {
      ctx.beginPath();
      if (look.shape === 'diamonds') {
        // its side corners are where a brick's top corners would be; a single period's top is the edge
        const cx = box.x + box.w / 2;
        ctx.moveTo(box.x - 1, box.y);
        ctx.lineTo(cx, Math.max(top - 1, box.y - box.h - 1));
        ctx.lineTo(box.x + box.w + 1, box.y);
        ctx.lineTo(cx, box.y + box.h + 1);
        ctx.closePath();
      } else if (look.shape === 'hexagons') {
        // its upper corners where a brick's are, its lower a slant above its bottom; a single period's top is the edge
        const cx = box.x + box.w / 2;
        const t = HEX_SLANT * box.h;
        ctx.moveTo(box.x - 1, box.y);
        ctx.lineTo(cx, Math.max(top - 1, box.y - t - 1));
        ctx.lineTo(box.x + box.w + 1, box.y);
        ctx.lineTo(box.x + box.w + 1, box.y + box.h - t);
        ctx.lineTo(cx, box.y + box.h + 1);
        ctx.lineTo(box.x - 1, box.y + box.h - t);
        ctx.closePath();
      } else ctx.rect(box.x - 1, box.y - 1, box.w + 2, box.h + 2);
    };
    ctx.strokeStyle = paint.surface;
    ctx.lineWidth = 4;
    outline();
    ctx.stroke();
    ctx.strokeStyle = paint.ink;
    ctx.lineWidth = 2;
    outline();
    ctx.stroke();
  }

  /** What the pointer moves: what is pointed at, and the marks that come up by it. */
  function drawOverlay(): void {
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, over.width, over.height);
    drawPointed();
    if (onEdge()) drawStanding();
  }
  function drawPointed(): void {
    const ctx = octx;
    // the cursor says a click opens: a stretch pointed at by the mouse, not all the periods shown
    st.classList.toggle('is-pointing', !!hover && !scrub && !move && !swap && fill >= 1 && !isWhole(hover));
    // or cuts the rows: a row's label, underlined
    const row = rowHover === null ? undefined : rowLabels.find((r) => r.length === rowHover);
    st.classList.toggle('is-row', !!row);
    if (row) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = paint.row.color;
      ctx.fillRect(row.left + 3, row.y + 7, row.right - row.left - 5, 1);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    const s = shown();
    if (!s || move || swap || depthMove || fill < 1) {
      mark.hidden = true;
      return;
    }
    const c = s.c;
    // the same periods marked on the timeline
    mark.hidden = false;
    mark.style.left = `${bx(c.y)}px`;
    mark.style.width = `${Math.max(2, bx(c.y + c.k + 1) - bx(c.y))}px`;
    // (a period pointed at on the timeline outside the periods shown has no cell)
    if (c.y < sel.a || c.y + c.k > sel.b) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    markStretch(ctx, cellBox(c), TOP);
  }

  /** A stretch pointed at: its periods along the top edge, dashed lines from them down to its cell, and the ring around the cell. */
  function markStretch(ctx: CanvasRenderingContext2D, box: ReturnType<typeof cellBox>, top: number): void {
    ctx.strokeStyle = paint.ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(box.left, top);
    ctx.lineTo(box.x, box.y);
    ctx.moveTo(box.right, top);
    ctx.lineTo(box.x + box.w, box.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(box.left, top - 2);
    ctx.lineTo(box.right, top - 2);
    ctx.stroke();
    ringCell(ctx, box, top);
  }

  function drawStrip(): void {
    const ctx = sctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, strip.width, strip.height);
    if (!BW) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!swap) {
      stripPeriods(cur, 1);
      stripTicks(cur, 1);
      return;
    }
    const { out, into } = swapAlphas();
    stripPeriods(swap.from, out);
    stripPeriods(cur, into);
    if (swap.from.first === cur.first && swap.from.last === cur.last) stripTicks(cur, 1);
    else {
      stripTicks(swap.from, out);
      stripTicks(cur, into);
    }
  }

  /** A series' periods along its timeline, one cell each, coloured as the triangle's top row, and its marks. */
  function stripPeriods(s: AnySeries, alpha: number): void {
    if (alpha <= 0) return;
    const ctx = sctx;
    ctx.globalAlpha = alpha;
    for (let y = s.first; y <= s.last; y++) {
      const c = stepAt(s, y, 0);
      if (c < 0) continue;
      const x0 = bxOf(s, y);
      const x1 = bxOf(s, y + 1);
      ctx.fillStyle = colorIn(cssIn(palettes, s), c);
      ctx.fillRect(x0, 0, x1 - x0 + 0.5, BAND);
    }
    const own = ownShape();
    for (const y of marksOf(s)) {
      const x0 = bxOf(s, y);
      const x1 = bxOf(s, y + 1);
      if (own) {
        const h = clamp((x1 - x0) * 1.35, 7, BAND * 0.65);
        drawShape(ctx, own, (x0 + x1) / 2, (BAND + h) / 2, h);
      } else dot(ctx, (x0 + x1) / 2, BAND / 2, clamp((x1 - x0) * 0.28, 1.5, 3.5));
    }
    ctx.globalAlpha = 1;
  }

  /** The labels under a series' timeline, at the starts of periods, as many as fit. */
  function stripTicks(s: AnySeries, alpha: number): void {
    if (alpha <= 0 || opt.ticks === false) return;
    const ctx = sctx;
    ctx.globalAlpha = alpha;
    ctx.font = paint.tick.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const per = (BW - 2 * PAD) / lengthOf(s);
    const widest = Math.max(ctx.measureText(labels.tick(s.first)).width, ctx.measureText(labels.tick(s.last + 1)).width);
    const need = Math.max(44, widest + 14);
    const every = EVERY.find((e) => e * per >= need) ?? EVERY[EVERY.length - 1];
    const ys: number[] = [];
    for (let y = s.first; y <= s.last + 1; y++) if (y % every === 0) ys.push(y);
    const placed = spaced(
      ys.map((y) => bxOf(s, y)),
      14,
      BW - 14,
      Math.max(36, widest + 8),
    );
    ys.forEach((y, i) => {
      const x = bxOf(s, y);
      ctx.fillStyle = paint.axis;
      ctx.fillRect(x - 0.5, BAND + 2, 1, 5);
      const at = placed[i];
      if (at === null) return;
      ctx.fillStyle = paint.tick.color;
      ctx.fillText(labels.tick(y), at, BAND + 19);
    });
    ctx.globalAlpha = 1;
  }

  let joined = false; // the two dates written as one, over a narrow stretch
  /** Put the band, the handles, the shades and the tags where the view is. */
  function placeBrush(): void {
    // A change of series that moves the chosen periods: the band comes in with the new series.
    const o = swap?.brushMoved ? String(swapAlphas().into) : '';
    for (const el of [dimA, dimB, band, handleA, handleB, tagA, tagB]) el.style.opacity = o;
    const a = bx(view.a);
    const b = bx(view.b);
    // the shades at the periods chosen, whatever the handles do: what is clear between them is what is chosen
    const clear = Math.max(LEAST, b - a) / 2;
    dimA.style.width = `${Math.max(0, (a + b) / 2 - clear)}px`;
    dimB.style.width = `${Math.max(0, BW - (a + b) / 2 - clear)}px`;
    // the handles on their ends, or either side of them where they are too near for both (at the
    // timeline's very end, a little past it, so that they never cover the periods chosen)
    const size = { width: HW, gap: Math.max(0, opt.handleGap ?? HANDLE_GAP), lo: PAD - HW / 2, hi: BW - PAD + HW / 2 };
    const at = handlesAt(a, b, size);
    band.style.left = `${at.a}px`;
    band.style.width = `${Math.max(0, at.b - at.a)}px`;
    handleA.style.left = `${at.a}px`;
    handleB.style.left = `${at.b}px`;
    const inner = `${innerMargin(at, size)}px`;
    for (const h of [handleA, handleB]) h.style.setProperty('--_inner', inner);
    const ta = labels.period(sel.a);
    const tb = labels.period(sel.b);
    const both = sel.a === sel.b ? ta : `${ta} to ${tb}`;
    joined = sel.a === sel.b || b - a < 96;
    tagA.textContent = joined ? both : ta;
    tagA.classList.toggle('is-joined', joined);
    tagB.hidden = joined;
    tagB.textContent = tb;
    const halfA = tagA.offsetWidth / 2;
    const halfB = tagB.offsetWidth / 2;
    tagA.style.left = `${clamp(joined ? (a + b) / 2 : a, halfA, BW - halfA)}px`;
    tagB.style.left = `${clamp(b, halfB, BW - halfB)}px`;
    for (const [h, value, label, min, max] of [
      [handleA, sel.a, labels.first, cur.first, sel.b],
      [handleB, sel.b, labels.last, sel.a, cur.last],
      [band, sel.a, labels.range, cur.first, cur.last - (sel.b - sel.a)],
    ] as const) {
      h.setAttribute('aria-valuemin', String(min));
      h.setAttribute('aria-valuemax', String(max));
      h.setAttribute('aria-valuenow', String(value));
      h.setAttribute('aria-valuetext', h === band ? both : labels.period(value));
      h.setAttribute('aria-label', label);
    }
    // (the whole series has nowhere to slide: no stop for Tab)
    band.tabIndex = isAll() ? -1 : 0;
    band.setAttribute('aria-disabled', String(isAll()));
  }

  /**
   * Put the depth's handle where the rows are cut (at the triangle's foot where they are not): on the
   * triangle's right side, at the middle of the diamonds' or hexagons' zigzag or the bricks' foot; its value beside
   * it, on the side with room.
   */
  let gripY = 0;
  /** How far above the cut, in rows, the handle sits: the middle of its zigzag (none for bricks). */
  const gripRise = (): number => (look.shape === 'diamonds' ? 0.5 : look.shape === 'hexagons' ? HEX_SLANT / 2 : 0);
  function placeDepth(): void {
    const off = opt.depthHandle !== true || !W || sel.a === sel.b;
    grip.hidden = off;
    gripTag.hidden = off;
    if (off) return;
    const m = view.b - view.a;
    const cw = TW / m;
    const ch = H / m;
    const d = rowsShown();
    gripY = TOP + (d - gripRise()) * ch;
    // the right side there: of the diamonds at that height, of the last row of bricks shown, half way down the hexagons' last slant
    const side = X0 + TW - ((look.shape === 'bricks' ? d - 1 : d - 0.5) / 2) * cw;
    const gw = grip.offsetWidth;
    const left = clamp(side + GRIP_GAP, 0, Math.max(0, W - gw));
    grip.style.left = `${left}px`;
    grip.style.top = `${gripY}px`;
    grip.classList.toggle('is-cut', d < m);
    // its value: the rows shown of the periods chosen (where fewer are chosen than the depth, all)
    const span = sel.b - sel.a + 1;
    const n = Math.min(depth, span);
    const text = labels.row(n, n === span, { a: sel.a, b: sel.b });
    grip.setAttribute('aria-valuemin', '1');
    grip.setAttribute('aria-valuemax', String(span));
    grip.setAttribute('aria-valuenow', String(n));
    grip.setAttribute('aria-valuetext', text);
    grip.setAttribute('aria-label', labels.depth);
    gripTag.textContent = text;
    // beside it on the cut's line where there is room; else under it, clear of the triangle's side
    // (over it, at the foot of the stage)
    const tw = gripTag.offsetWidth;
    const th = gripTag.offsetHeight;
    const gh = grip.offsetHeight;
    const beside = left + gw + 6 + tw <= W;
    const below = gripY + gh / 2 + 2 + th <= TOP + H + BOTTOM;
    gripTag.style.left = `${beside ? left + gw + 6 : clamp(left, 0, Math.max(0, W - tw))}px`;
    gripTag.style.top = `${beside ? gripY - th / 2 : below ? gripY + gh / 2 + 2 : gripY - gh / 2 - 2 - th}px`;
  }

  // ---------------------------------------------------------------- the frame loop

  let frame = 0;
  let whole = false; // the next frame draws everything, not only what the pointer moves
  /** Draw at the next frame: everything, or (all false) only the overlay, which follows the pointer. */
  function schedule(all = true): void {
    if (destroyed) return;
    if (all) whole = true;
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function tick(now: number): void {
    frame = 0;
    const mo = motion();
    // how far along an animation of `ms` from `start` is (0 to 1); one of no length is done
    const done = (start: number, ms: number) => (ms > 0 ? clamp((now - start) / ms) : 1);
    const all = whole || !!move || !!swap || !!recolor || !!depthMove || (fill < 1 && fillStart >= 0);
    whole = false;
    let busy = false;
    if (move) {
      const t = done(move.start, mo.move);
      const e = easeInOut(t);
      view = { a: move.from.a + (move.to.a - move.from.a) * e, b: move.from.b + (move.to.b - move.from.b) * e };
      if (t >= 1) {
        const m = move;
        view = m.to;
        move = null;
        settled(m.cause, m.step);
        // the pointer may rest on a cell of the new view
        const p = resting();
        if (p) {
          hover = pick(p.x, p.y);
          if (hover) point(hover, p.x, p.y);
        }
      } else busy = true;
    }
    if (depthMove) {
      // (after the camera: a cut gliding to every row goes to the foot of the periods on screen)
      const t = done(depthMove.start, mo.move);
      const to = Number.isFinite(depthMove.to) ? depthMove.to : view.b - view.a;
      depthNow = depthMove.from + (to - depthMove.from) * easeInOut(t);
      if (t >= 1) {
        depthNow = depthMove.to;
        depthMove = null;
      } else busy = true;
    }
    if (swap) {
      swap.t = done(swap.start, mo.swap);
      if (swap.t >= 1) {
        swap = null;
        const p = resting();
        if (p) {
          hover = pick(p.x, p.y);
          if (hover) point(hover, p.x, p.y);
        }
      } else busy = true;
    }
    if (recolor) {
      recolor.t = done(recolor.start, mo.recolor);
      if (recolor.t >= 1) recolor = null;
      else busy = true;
    }
    if (fill < 1 && fillStart >= 0) {
      fill = easeInOut(done(fillStart, mo.fill));
      if (fill < 1) busy = true;
    }
    if (all) {
      drawTriangle();
      drawStrip();
      placeBrush();
      placeDepth();
    }
    const raising = raiseMarks(now);
    drawOverlay();
    placeGhost();
    pointed();
    if (busy) schedule();
    else if (raising) schedule(false);
  }

  /**
   * What a frame draws, drawn now, as the last frame left it: no animation moves on and no event is
   * sent (the frames go on with any animation). For a layout that changed, so that the canvases its
   * new sizes wiped are drawn before the page is painted.
   */
  function drawNow(): void {
    if (destroyed) return;
    drawTriangle();
    drawStrip();
    placeBrush();
    placeDepth();
    drawOverlay();
    placeGhost();
  }

  // ---------------------------------------------------------------- changing what is shown

  /**
   * Show the periods a to b. It glides there and then settles; `instant` jumps without settling, for a
   * drag in progress, whose end settles it.
   */
  function show(a: number, b: number, how: { instant?: boolean; animate?: boolean; cause?: Cause; step?: boolean } = {}): void {
    const cause = how.cause ?? 'api';
    const step = how.step ?? false;
    sel = { a: clamp(Math.round(a), cur.first, cur.last), b: clamp(Math.round(b), cur.first, cur.last) };
    if (sel.b < sel.a) sel = { a: sel.b, b: sel.a };
    if (sel.a !== lastSel.a || sel.b !== lastSel.b) {
      lastSel = { ...sel };
      emit('select', { ...sel });
    }
    const to = { a: sel.a, b: sel.b + 1 };
    if (how.instant || how.animate === false || reduced()) {
      move = null;
      view = to;
      if (!how.instant) settled(cause, step);
    } else move = { from: { ...view }, to, start: performance.now(), cause, step };
    touchPick = null;
    hover = null;
    if (cursor) cursor = { y: sel.a, k: deepest() };
    // the whole series' band chooses periods when dragged, as the timeline does: its cursor says so
    tl.classList.toggle('is-whole', isAll());
    schedule();
  }

  function settled(cause: Cause, step: boolean): void {
    emit('settle', { a: sel.a, b: sel.b, cause, step });
  }

  /**
   * Cut the rows at a depth, in periods (Infinity: every row). It glides there unless `animate` is
   * false (a drag, the keys); the event says so as it comes to rest (`done`), or while a drag moves it.
   */
  function setDepth(next: number, how: { animate: boolean; cause: Cause; step: boolean; done: boolean }): void {
    next = Number.isFinite(next) ? Math.max(1, Math.round(next)) : Infinity;
    const changed = next !== depth;
    depth = next;
    if (changed) {
      if (how.animate && !reduced() && motion().move > 0) depthMove = { from: rowsShown(), to: next, start: performance.now() };
      else {
        depthMove = null;
        depthNow = next;
      }
      // nothing pointed at under the cut
      const deep = deepest();
      if (cursor && cursor.k > deep) cursor = { y: cursor.y, k: deep };
      if (touchPick && touchPick.k > deep) touchPick = null;
      if (hover && hover.k > deep) {
        hover = null;
        hideTip();
      }
      schedule();
    }
    if (changed || how.done) emit('depth', { depth: Number.isFinite(depth) ? depth : null, cause: how.cause, step: how.step, done: how.done });
  }

  /**
   * Another series, where the last one was: fading in over it, or (`animate` false, or motion reduced)
   * drawn at once, which is how a host renames what it shows (a series with the same places and
   * periods) with nothing moving.
   */
  function setSeries(next: AnySeries, range: { a?: number; b?: number; animate?: boolean } = {}): void {
    if (!(lengthOf(next) > 0)) throw new Error('a series needs at least one period');
    const animate = range.animate !== false;
    if (next === cur) {
      show(range.a ?? cur.first, range.b ?? cur.last, { animate, cause: 'series' });
      return;
    }
    const fade = animate && !reduced();
    if (fade) stepsOf(cur); // the series going keeps its colours, to fade out in
    const was = { from: cur, view: { ...view }, sel: { ...sel } };
    // (at once, marks come up stay so: a series renamed, under a mouse at rest, has nothing moving)
    raised.set(next, fade ? new Map() : new Map(raised.get(cur)));
    cur = next;
    recolor = null; // a change of series takes over from a change of colours
    tri.setAttribute('aria-label', labels.name(cur));
    hover = null;
    cursor = null;
    // the new series' periods at once: it comes in where the last was, with no glide between two timelines
    show(range.a ?? cur.first, range.b ?? cur.last, { instant: true });
    if (fade) {
      const brushMoved = Math.abs(bxOf(was.from, was.view.a) - bx(view.a)) > 1 || Math.abs(bxOf(was.from, was.view.b) - bx(view.b)) > 1;
      swap = { ...was, start: performance.now(), t: 0, brushMoved };
      hideTip();
    } else swap = null; // (a fade still under way ends here: this change is at once)
    settled('series', false);
    if (!fade) {
      // at once, a mouse resting on the triangle points into the new series now, as at a fade's end
      // (and `point` says so at the next frame, though the stretch may be the same); else the last
      // series' tip goes
      const p = resting();
      hover = p ? pick(p.x, p.y) : null;
      if (p && hover) {
        point(hover, p.x, p.y);
        lastPointed = '';
      } else hideTip();
    }
  }

  /** Before the colours change: keep what is on screen, to fade the new colours in over it. */
  function startRecolor(): void {
    // two changes at once fade from what was on screen
    const keep = recolor && recolor.t === 0 ? recolor : null;
    const from = keep ? keep.from : steps;
    const fromCss = keep ? keep.fromCss : palettes;
    const fromShape = keep ? keep.fromShape : look.shape;
    const fromClasses = keep ? keep.fromClasses : classes;
    steps = new Map();
    classes = new Map();
    recolor = reduced() || swap || fill < 1 ? null : { from, fromCss, fromShape, fromClasses, start: performance.now(), t: 0 };
  }

  // ---------------------------------------------------------------- the triangle: pointer and keys

  /**
   * The stretch a point of the stage (in its pixels) picks, or null: the one under it, or within the
   * reach of the triangle the nearest on its edge (pick.ts). `held`, the stretch pointed at so far,
   * keeps the point a little past its border.
   */
  function pickStage(px: number, py: number, held: ICell | null): ICell | null {
    const m = view.b - view.a;
    // (the rows shown: under a cut, its last row is the foot the pointer is held to)
    const frame = { x0: X0, top: TOP, cw: TW / m, ch: H / m, va: view.a, a: sel.a, b: sel.b, shape: look.shape, rows: Math.max(1, Math.round(rowsShown())) };
    return pickCell(frame, px, py, held, opt.reach ?? REACH, opt.hold ?? HOLD);
  }
  function pick(clientX: number, clientY: number, held: ICell | null = null): ICell | null {
    const r = tri.getBoundingClientRect();
    if (!r.width) return null; // (a scape not shown: its box takes no room, and its last layout stays)
    return pickStage(clientX - r.left, clientY - r.top, held);
  }
  const same = (a: ICell | null, b: ICell | null) => a?.y === b?.y && a?.k === b?.k;
  /** The length of the row whose label is at a point of the window, where a click cuts the rows (clickRows), or null. */
  function rowLabelAt(clientX: number, clientY: number): number | null {
    if (opt.clickRows !== true || move || swap || fill < 1) return null;
    const r = tri.getBoundingClientRect();
    if (!r.width) return null;
    const x = clientX - r.left;
    const y = clientY - r.top;
    return rowLabels.find((l) => x >= l.left && x <= l.right && Math.abs(y - l.y) <= 8)?.length ?? null;
  }
  /** A click on a row's label: the rows cut there; on the last row shown's, every row again. */
  function cutAtRow(length: number): void {
    const span = sel.b - sel.a + 1;
    const again = depth < span && length === Math.min(depth, span);
    setDepth(again || length >= span ? Infinity : length, { animate: true, cause: 'click', step: true, done: true });
  }
  /** The stretch of all the periods shown, which a click has nowhere to open. */
  const isWhole = (c: ICell) => c.y === sel.a && c.k === sel.b - sel.a;

  function point(c: ICell | null, clientX: number, clientY: number, touch = false): void {
    hover = c;
    if (c) showTip(c, 'pointer', clientX, underMarks(clientY), 12);
    else hideTip(touch ? 1500 : 0);
    schedule(false);
  }

  const cleanups: (() => void)[] = [];
  function listen<T extends EventTarget>(t: T, type: string, f: (e: never) => void, o?: AddEventListenerOptions | boolean): void {
    t.addEventListener(type, f as EventListener, o);
    cleanups.push(() => t.removeEventListener(type, f as EventListener, o));
  }

  // A mouse points from anywhere on the page, since the triangle's edges reach past its canvas (above
  // the top, below the foot, beside a corner that touches the box's side); but not from the timeline,
  // which points for itself, nor from another scape, nor from anything of the page that lies over this
  // one (a panel, a menu, a bar stuck to the window's top, a dialog: cover.ts). A click opens what it
  // points at where the click is the scape's own, on its canvas.
  let lastPointer: { x: number; y: number } | null = null; // the mouse, where it may point here
  /** Whether an element is the timeline's, or another scape's. */
  function elsewhere(t: EventTarget | null): boolean {
    if (!(t instanceof Element)) return false;
    if (tl.contains(t) || t === grip) return true;
    const box = t.closest('.elnascape-stage, .elnascape-timeline');
    return !!box && box !== st;
  }
  /** What a node is inside: its parent, or from a shadow root its host. */
  const outer = (n: Node): Node | null => n.parentNode ?? (n instanceof ShadowRoot ? n.host : null);
  /** Whether an element is in the browser's top layer, drawn over everything: an open popover, a modal dialog. */
  function inTopLayer(el: Element): boolean {
    return [':modal', ':popover-open'].some((s) => {
      try {
        return el.matches(s);
      } catch {
        return false; // (a browser without the selector has no such layer)
      }
    });
  }
  /**
   * Whether something of the page lies over the scape where the mouse is, on `t` (cover.ts). The
   * canvas doesn't, nor does anything the stage is inside: that is the page under it.
   */
  function covered(t: EventTarget | null, x: number, y: number): boolean {
    if (t === tri || !(t instanceof Element)) return false;
    const under: Node[] = [];
    for (let n: Node | null = st; n; n = outer(n)) under.push(n);
    const on: Above[] = [];
    for (let n: Node | null = t; n && !under.includes(n); n = outer(n)) {
      if (n instanceof Element) on.push({ box: n.getBoundingClientRect(), topLayer: inTopLayer(n) });
    }
    return on.length > 0 && isCovered(tri.getBoundingClientRect(), x, y, on);
  }
  /** What a mouse event is on (inside a shadow root too, where the window is told only of its host). */
  const targetOf = (e: Event): EventTarget | null => e.composedPath()[0] ?? e.target;
  /**
   * The mouse at rest, where it may still point here: it hasn't moved since, so what it is on is asked
   * again, in case something has come over the scape under it (a panel opened by a key).
   */
  function resting(): { x: number; y: number } | null {
    const p = lastPointer;
    if (!p) return null;
    const root = st.getRootNode();
    const t = (root instanceof ShadowRoot ? root.elementFromPoint(p.x, p.y) : null) ?? document.elementFromPoint(p.x, p.y);
    if (elsewhere(t) || covered(t, p.x, p.y)) pointNowhere(t, true);
    return lastPointer;
  }
  /**
   * The mouse on something that is not this scape's to point from: it points at nothing here. `stale`:
   * a tip still up for a stretch no longer pointed at goes too (a change of periods leaves the tip up
   * until the mouse at rest points again, and here it won't).
   */
  function pointNowhere(t: EventTarget | null, stale = false): void {
    lastPointer = null;
    if (rowHover !== null) {
      rowHover = null;
      schedule(false);
    }
    if (!hover && !stale) return;
    hover = null;
    if (!(t instanceof Node && tl.contains(t))) hideTip(); // (the timeline shows its own)
    schedule(false);
  }
  listen(
    window,
    'pointermove',
    (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const t = targetOf(e);
      if (elsewhere(t) || covered(t, e.clientX, e.clientY)) return pointNowhere(t);
      lastPointer = { x: e.clientX, y: e.clientY };
      if (move || swap) return;
      // on a row's label, the label (a click cuts the rows there), and no stretch
      const L = t === tri ? rowLabelAt(e.clientX, e.clientY) : null;
      if (L !== rowHover) {
        rowHover = L;
        schedule(false);
      }
      if (L !== null) {
        if (hover) point(null, e.clientX, e.clientY);
        return;
      }
      const c = pick(e.clientX, e.clientY, hover);
      if (!same(c, hover)) point(c, e.clientX, e.clientY);
      else if (c) {
        showTip(c, 'pointer', e.clientX, underMarks(e.clientY), 12);
        if (refocused()) schedule(false); // (down in the rows, over another period of the same stretch)
      }
    },
    { passive: true, capture: true },
  );
  // the mouse out of the window (or into a frame)
  listen(document, 'pointerout', (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.relatedTarget) return;
    lastPointer = null;
    if (rowHover !== null) {
      rowHover = null;
      schedule(false);
    }
    if (!hover || scrub) return;
    hover = null;
    hideTip();
    schedule(false);
  });
  // Anything scrolling under a pointer at rest (the page, or a box around the scape): the tip goes.
  listen(
    document,
    'scroll',
    () => {
      hideTip();
      if (!hover || scrub) return;
      hover = null;
      lastPointer = null;
      schedule(false);
    },
    { passive: true, capture: true },
  );

  // On touch: a first tap points at a stretch, and a second on it opens it. A finger held still
  // (HOLD_MS) points too, and sliding it then points at what it passes, with the same edges as a
  // mouse, the tip over the finger and the page not scrolling; lifting it leaves the last stretch as a
  // first tap. (Until 0.4.0, the finger held brought a magnifier.)
  let holdTimer = 0;
  let held: { id: number; x0: number; y0: number; x: number; y: number } | null = null;
  let opened = -Infinity; // when a click last opened a stretch (isOwnClick)
  const fingerBox = (x: number, y: number): Box => ({ top: y - FINGER, bottom: y + FINGER, left: x - FINGER, right: x + FINGER });
  function startScrub(id: number, x: number, y: number): void {
    scrub = { id, x };
    try {
      tri.setPointerCapture(id);
    } catch {
      // (a pointer already gone: lifting it, or its cancel, ends the slide)
    }
    touchPick = null;
    hover = null;
    moveScrub(x, y);
  }
  function moveScrub(x: number, y: number): void {
    if (scrub) scrub.x = x;
    hover = pick(x, y, hover);
    if (hover) showTip(hover, 'hold', x, y, 8, withMarks(fingerBox(x, y)));
    else hideTip();
    schedule(false);
  }
  /** The finger lifted (`keep`: its stretch stays pointed at, as a first tap's) or taken away. */
  function endScrub(keep: boolean, x = 0, y = 0): void {
    const s = scrub;
    if (!s) return;
    scrub = null;
    if (tri.hasPointerCapture(s.id)) tri.releasePointerCapture(s.id);
    const c = hover;
    hover = null;
    if (keep && c) {
      touchPick = c;
      showTip(c, 'tap', x, y, 8, withMarks(fingerBox(x, y)), 'tap');
      hideTip(2600);
    } else hideTip();
    schedule(false);
  }
  function cancelHold(): void {
    window.clearTimeout(holdTimer);
    holdTimer = 0;
    held = null;
  }

  listen(tri, 'pointermove', (e: PointerEvent) => {
    if (scrub) {
      if (e.pointerId === scrub.id) moveScrub(e.clientX, e.clientY);
      return;
    }
    if (held && e.pointerId === held.id) {
      held.x = e.clientX;
      held.y = e.clientY;
      // a finger that moves is scrolling or swiping, not holding
      if (Math.hypot(e.clientX - held.x0, e.clientY - held.y0) > HOLD_SLOP) cancelHold();
    }
  });
  let down: { x: number; y: number } | null = null;
  listen(tri, 'pointerdown', (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
    if (scrub || !e.isPrimary || e.pointerType === 'mouse' || move || swap || fill < 1) return;
    // a finger (or a pen) held still: it points, and then slides
    cancelHold();
    held = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    holdTimer = window.setTimeout(() => {
      const h = held;
      holdTimer = 0;
      held = null;
      if (h && !scrub && !move && !swap) startScrub(h.id, h.x, h.y);
    }, HOLD_MS);
  });
  listen(tri, 'pointerup', (e: PointerEvent) => {
    if (scrub) {
      if (e.pointerId === scrub.id) endScrub(true, e.clientX, e.clientY);
      down = null;
      return;
    }
    cancelHold();
    const mouse = e.pointerType === 'mouse';
    if (!down || (mouse && e.button !== 0) || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
    down = null;
    // a row's label: the rows cut there (at once for a finger too: a label shows nothing to tap twice for)
    const row = rowLabelAt(e.clientX, e.clientY);
    if (row !== null) {
      opened = performance.now();
      touchPick = null;
      cutAtRow(row);
      return;
    }
    const c = pick(e.clientX, e.clientY, mouse ? hover : touchPick);
    if (!c || move || swap) return;
    if (!mouse && !same(touchPick, c)) {
      // a first tap shows the stretch; a second on the same one opens it
      touchPick = c;
      point(null, e.clientX, e.clientY, true);
      showTip(c, 'tap', e.clientX, underMarks(e.clientY), 12, undefined, 'tap');
      hideTip(2600);
      schedule(false);
      return;
    }
    if (isWhole(c)) return;
    hover = null;
    hideTip();
    opened = performance.now();
    show(c.y, c.y + c.k, { cause: 'open', step: true });
  });
  listen(tri, 'pointercancel', (e: PointerEvent) => {
    if (scrub?.id === e.pointerId) endScrub(false);
    cancelHold();
  });
  // (the pointer taken away otherwise: the browser's own gesture, another element's capture)
  listen(tri, 'lostpointercapture', (e: PointerEvent) => {
    if (scrub?.id === e.pointerId) endScrub(false);
  });
  // On touch, no menu from a long press, and no scrolling while sliding (until a finger has been held
  // still, a swipe scrolls the page as ever: touch-action pan-y)
  listen(tri, 'contextmenu', (e: Event) => {
    if (scrub || held) e.preventDefault();
  });
  listen(
    tri,
    'touchmove',
    (e: TouchEvent) => {
      if (scrub) e.preventDefault();
    },
    { passive: false },
  );

  listen(tri, 'focus', () => {
    cursor = { y: sel.a, k: deepest() };
    schedule();
  });
  listen(tri, 'blur', () => {
    cursor = null;
    schedule();
  });
  listen(tri, 'keydown', (e: KeyboardEvent) => {
    const c = cursor ?? { y: sel.a, k: deepest() };
    const deep = deepest();
    let next: ICell | null = null;
    if (e.key === 'ArrowLeft') next = { y: Math.max(sel.a, c.y - 1), k: c.k };
    else if (e.key === 'ArrowRight') next = { y: Math.min(sel.b - c.k, c.y + 1), k: c.k };
    else if (e.key === 'ArrowUp') next = c.k > 0 ? { y: c.y, k: c.k - 1 } : c;
    else if (e.key === 'ArrowDown') next = c.k < deep ? (c.y + c.k + 1 <= sel.b ? { y: c.y, k: c.k + 1 } : { y: c.y - 1, k: c.k + 1 }) : c;
    else if (e.key === 'Enter' || e.key === ' ') {
      show(c.y, c.y + c.k, { cause: 'open', step: true });
      cursor = { y: c.y, k: c.k };
    } else if (e.key === 'Escape') {
      // the whole series already shown: Escape is the host's (to leave a full window, say)
      if (sel.a === cur.first && sel.b === cur.last) return;
      show(cur.first, cur.last, { cause: 'whole', step: true });
    } else return;
    e.preventDefault();
    if (next) {
      cursor = next;
      emit('cursor', { cell: { a: next.y, b: next.y + next.k } });
    }
    schedule(false);
  });

  // ---------------------------------------------------------------- the timeline: drag and keys

  /**
   * The periods a click on period y of the timeline chooses: the nearer end moves there, and past
   * either end, that end. A single period has no nearer end: a click on either side expands that way.
   */
  function clickTo(y: number): { a: number; b: number } {
    if (y < sel.a) return { a: y, b: sel.b };
    if (y > sel.b) return { a: sel.a, b: y };
    return y - sel.a <= sel.b - y ? { a: y, b: sel.b } : { a: sel.a, b: y };
  }

  // Pointing at the timeline (a mouse; not on a handle or a date, and not while dragging): the period under the
  // pointer, in the tip and marked on the triangle's top row; and where a click would put the nearer
  // end, a ghost of that handle with the period over it. On the band a click does nothing: no ghost.
  let stripOnBand = false;
  function hoverStrip(e: PointerEvent): void {
    if (e.pointerType !== 'mouse' || move || swap) return;
    const t = e.target as Element;
    const y = t === handleA || t === handleB || t === tagA || t === tagB ? null : clamp(Math.floor(yearAt(e.clientX - tl.getBoundingClientRect().left)), cur.first, cur.last);
    if (y !== stripHover || stripOnBand !== (t === band)) {
      stripHover = y;
      stripOnBand = t === band;
      schedule(false);
    }
    if (y === null) {
      hideTip();
      return;
    }
    // (with the triangle right under it, under the marks that come up there for this period)
    showTip({ y, k: 0 }, 'timeline', e.clientX, funnelOn ? underMarks(e.clientY) : e.clientY, 12);
  }
  function leaveStrip(): void {
    if (stripHover === null) return;
    stripHover = null;
    stripOnBand = false;
    hideTip();
    schedule(false);
  }
  /**
   * The ghost of the handle a click would move, where it would go, with its period; a handle's own tag
   * gives way where they would meet (it goes clear, and still takes the pointer, which brings it back).
   */
  function placeGhost(): void {
    const to = stripHover === null || stripOnBand || drag || move || swap ? null : clickTo(stripHover);
    const end = to ? (to.a !== sel.a ? 'a' : to.b !== sel.b ? 'b' : null) : null;
    ghost.hidden = !end;
    tagGhost.hidden = !end;
    tagA.classList.remove('is-behind');
    tagB.classList.remove('is-behind');
    if (!to || !end) return;
    const x = end === 'a' ? bx(to.a) : bx(to.b + 1);
    ghost.style.left = `${x}px`;
    tagGhost.textContent = labels.period(end === 'a' ? to.a : to.b);
    const half = tagGhost.offsetWidth / 2;
    const at = clamp(x, half, BW - half);
    tagGhost.style.left = `${at}px`;
    for (const t of [tagA, tagB]) {
      if (!t.hidden && Math.abs(parseFloat(t.style.left) - at) < (t.offsetWidth + tagGhost.offsetWidth) / 2 + 6) t.classList.add('is-behind');
    }
  }

  // A date drags what it names: its end, or, where the two are written as one, the stretch. `from`:
  // where the pointer took hold, and where the end it drags was (edgeAt).
  let drag: { kind: 'a' | 'b' | 'band' | 'new'; x0: number; from: { x: number; edge: number }; sel0: { a: number; b: number }; anchor: number; moved: boolean } | null = null;
  listen(tl, 'pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    const t = e.target as Element;
    if (!ours.includes(t) && t !== tl) return; // (a host's own element in the timeline)
    const x = e.clientX - tl.getBoundingClientRect().left;
    const kind = t === band || (t === tagA && joined) ? 'band' : t === handleA || t === tagA ? 'a' : t === handleB || t === tagB ? 'b' : 'new';
    const from = { x, edge: bx(kind === 'a' ? view.a : view.b) };
    drag = { kind, x0: e.clientX, from, sel0: { ...sel }, anchor: clamp(Math.floor(yearAt(x)), cur.first, cur.last), moved: false };
    tl.setPointerCapture(e.pointerId);
    // what is taken has the focus, for the keys after (the whole series' band has nowhere to slide)
    if (kind === 'a' || kind === 'b') (kind === 'a' ? handleA : handleB).focus({ preventScroll: true });
    else if (kind === 'band' && !isAll()) {
      band.focus({ preventScroll: true });
      band.classList.add('is-taken'); // (no focus ring around the stretch for a pointer's drag: the first key brings it)
    }
    tl.classList.toggle('is-sizing', kind === 'a' || kind === 'b');
    tl.classList.toggle('is-sliding', kind === 'band' && !isAll());
    leaveStrip();
    e.preventDefault();
  });
  listen(tl, 'pointermove', (e: PointerEvent) => {
    if (!drag) {
      hoverStrip(e);
      return;
    }
    const x = e.clientX - tl.getBoundingClientRect().left;
    const year = yearAt(x);
    if (!drag.moved && Math.abs(e.clientX - drag.x0) > 3) {
      drag.moved = true;
      // The whole series' band has nowhere to go: dragging across it chooses the periods dragged over.
      if (drag.kind === 'band' && drag.sel0.a === cur.first && drag.sel0.b === cur.last) drag.kind = 'new';
    }
    if (!drag.moved) return;
    if (drag.kind === 'a' || drag.kind === 'b') {
      // The end dragged may pass the other, the two trading places, the other end's period staying:
      // so a stretch squeezed to one period opens again whichever handle is grabbed, either way.
      const edge = clamp(Math.round(yearAt(edgeAt(x, drag.from))), cur.first, cur.last + 1);
      const fixed = drag.kind === 'a' ? drag.sel0.b : drag.sel0.a;
      if (edge > fixed) show(fixed, edge - 1, { instant: true });
      else show(edge, fixed, { instant: true });
      // the handle under the pointer has the focus, for the keys after
      const active = edge > fixed ? handleB : handleA;
      if (document.activeElement !== active) active.focus({ preventScroll: true });
    } else if (drag.kind === 'band') {
      const shift = Math.round(((e.clientX - drag.x0) / (BW - 2 * PAD)) * len());
      const width = drag.sel0.b - drag.sel0.a;
      const a = clamp(drag.sel0.a + shift, cur.first, cur.last - width);
      show(a, a + width, { instant: true });
    } else {
      const y = clamp(Math.floor(year), cur.first, cur.last);
      show(Math.min(drag.anchor, y), Math.max(drag.anchor, y), { instant: true });
    }
  });
  const endDrag = (e: PointerEvent) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    tl.classList.remove('is-sizing', 'is-sliding');
    if (tl.hasPointerCapture(e.pointerId)) tl.releasePointerCapture(e.pointerId);
    if (!d.moved && d.kind === 'new') {
      // a click on the timeline moves the nearer end there (clickTo)
      const to = clickTo(d.anchor);
      if (to.a !== sel.a || to.b !== sel.b) show(to.a, to.b, { cause: 'click', step: true });
      return;
    }
    if (d.moved) settled('drag', true);
  };
  listen(tl, 'pointerup', endDrag);
  listen(tl, 'pointercancel', endDrag);
  listen(tl, 'pointerleave', leaveStrip);
  listen(tl, 'dblclick', (e: MouseEvent) => {
    if (!ours.includes(e.target as Element) && e.target !== tl) return;
    show(cur.first, cur.last, { cause: 'whole', step: true });
  });

  for (const h of [handleA, handleB]) {
    listen(h, 'keydown', (e: KeyboardEvent) => {
      const isA = h === handleA;
      const value = isA ? sel.a : sel.b;
      const by: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
      let next = value + (by[e.key] ?? 0);
      if (e.key === 'Home') next = isA ? cur.first : sel.a;
      else if (e.key === 'End') next = isA ? sel.b : cur.last;
      else if (!(e.key in by)) return;
      e.preventDefault();
      if (isA) show(clamp(next, cur.first, sel.b), sel.b, { instant: true });
      else show(sel.a, clamp(next, sel.a, cur.last), { instant: true });
      settled('key', false);
    });
  }

  // The band's keys slide the periods chosen, as many as they are: left and right by one, Page Up and
  // Down by ten, Home and End to either end of the series.
  listen(band, 'blur', () => band.classList.remove('is-taken'));
  listen(band, 'keydown', (e: KeyboardEvent) => {
    band.classList.remove('is-taken');
    if (isAll()) return;
    const by: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
    const width = sel.b - sel.a;
    let next: number;
    if (e.key === 'Home') next = cur.first;
    else if (e.key === 'End') next = cur.last - width;
    else if (e.key in by) next = clamp(sel.a + by[e.key], cur.first, cur.last - width);
    else return;
    e.preventDefault();
    show(next, next + width, { instant: true });
    settled('key', false);
  });

  // ---------------------------------------------------------------- the depth's handle: drag and keys

  // Dragged up and down, it cuts the rows where it is let go, a row at a time; to the foot, none. Keys:
  // up (or left) a row less, down (or right) a row more, Page Up and Down ten, Home a single period,
  // End every row.
  /** The depth the reader means by rows, of the periods chosen: down to the foot is every row. */
  const depthOf = (rows: number) => (rows >= sel.b - sel.a + 1 ? Infinity : Math.max(1, rows));
  let gripDrag: { id: number; dy: number; from: number; moved: boolean } | null = null;
  listen(grip, 'pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    // (held where it was taken: the pointer's distance from the cut's line)
    gripDrag = { id: e.pointerId, dy: e.clientY - st.getBoundingClientRect().top - gripY, from: depth, moved: false };
    grip.setPointerCapture(e.pointerId);
    grip.focus({ preventScroll: true });
    grip.classList.add('is-dragging');
    hideTip();
    e.preventDefault();
  });
  listen(grip, 'pointermove', (e: PointerEvent) => {
    if (!gripDrag || e.pointerId !== gripDrag.id) return;
    const ch = H / (view.b - view.a);
    if (!(ch > 0)) return;
    const y = e.clientY - st.getBoundingClientRect().top - gripDrag.dy;
    const rows = Math.round((y - TOP) / ch + gripRise());
    const next = depthOf(rows);
    if (next === depth) return;
    gripDrag.moved = true;
    setDepth(next, { animate: false, cause: 'drag', step: false, done: false });
  });
  const endGrip = (e: PointerEvent) => {
    const g = gripDrag;
    if (!g || e.pointerId !== g.id) return;
    gripDrag = null;
    if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId);
    grip.classList.remove('is-dragging');
    // (a drag that came back where it began says so, but is no step)
    if (g.moved) setDepth(depth, { animate: false, cause: 'drag', step: depth !== g.from, done: true });
  };
  listen(grip, 'pointerup', endGrip);
  listen(grip, 'pointercancel', endGrip);
  listen(grip, 'lostpointercapture', endGrip);
  listen(grip, 'keydown', (e: KeyboardEvent) => {
    const by: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, PageUp: -10, PageDown: 10 };
    const rows = Math.min(depth, sel.b - sel.a + 1);
    let next: number;
    if (e.key === 'Home') next = 1;
    else if (e.key === 'End') next = Infinity;
    else if (e.key in by) next = depthOf(rows + by[e.key]);
    else return;
    e.preventDefault();
    setDepth(next, { animate: false, cause: 'key', step: false, done: true });
  });

  // ---------------------------------------------------------------- watching the page

  // The first time the triangle comes into view, it fills in from the top row down.
  let fillWatch: IntersectionObserver | null = null;
  if (fill < 1) {
    fillWatch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((en) => en.isIntersecting)) return;
        fillWatch?.disconnect();
        fillWatch = null;
        fillStart = performance.now();
        schedule();
      },
      { threshold: 0.35 },
    );
    fillWatch.observe(st);
  }
  // A box that changes size: lay out again at the next frame.
  let sizeFrame = 0;
  const sizes = new ResizeObserver(() => {
    if (sizeFrame) return;
    sizeFrame = requestAnimationFrame(() => {
      sizeFrame = 0;
      relayout();
    });
  });
  sizes.observe(st);
  sizes.observe(tl);
  const onTheme = () => {
    if (opt.theme && opt.theme !== 'auto') return;
    readTheme();
    relayout(true);
  };
  listen(darkQuery, 'change', onTheme);
  // forced colours on or off: the frame's colours change (style.css), whatever the theme
  listen(forcedQuery, 'change', () => {
    readTheme();
    relayout(true);
  });
  // The font in: the labels drawn in it.
  document.fonts?.ready.then(() => {
    if (destroyed) return;
    readTheme();
    relayout(true);
  });

  // ---------------------------------------------------------------- starting

  tri.setAttribute('aria-label', labels.name(cur));
  tri.setAttribute('aria-roledescription', labels.kind);
  readTheme();
  doLayout();
  show(cur.first, cur.last, { instant: true });
  drawNow(); // (drawn before the host's next line, as after any layout)

  const api: Scape = {
    timeline: tl,
    stage: st,
    triangle: tri,
    get series() {
      return cur;
    },
    get selection() {
      return { a: sel.a, b: sel.b };
    },
    get pointed() {
      const s = shown();
      return s ? { a: s.c.y, b: s.c.y + s.c.k } : null;
    },
    get busy() {
      return !!move || !!swap;
    },
    get look() {
      return look;
    },
    setSeries,
    show(a, b, o = {}) {
      show(a, b, { animate: o.animate, cause: 'api' });
    },
    showAll(o = {}) {
      show(cur.first, cur.last, { animate: o.animate, cause: 'api' });
    },
    get depth() {
      return Number.isFinite(depth) ? depth : null;
    },
    setDepth(next, o = {}) {
      setDepth(next ?? Infinity, { animate: o.animate !== false, cause: 'api', step: false, done: true });
    },
    setLook(next) {
      if (sameLook(next, look)) return;
      startRecolor();
      look = next;
      readPalette();
      schedule();
    },
    placesChanged() {
      startRecolor();
      schedule();
    },
    setOptions(next) {
      // Only what changed: the words, the colours, the theme or the layout. The rest (motion,
      // reducedMotion, fillIn, reach, hold) is asked when it is next needed.
      const was = opt;
      opt = { ...opt, ...next };
      const changed = (k: keyof ScapeOptions) => k in next && !Object.is(next[k], was[k]);
      let draw = false;
      if (changed('labels')) {
        const before = labels;
        labels = { ...DEFAULT_LABELS, ...opt.labels };
        if ((Object.keys(labels) as (keyof Labels)[]).some((k) => labels[k] !== before[k])) {
          tri.setAttribute('aria-label', labels.name(cur));
          tri.setAttribute('aria-roledescription', labels.kind);
          draw = true;
        }
      }
      if (next.look && !sameLook(next.look, look)) {
        startRecolor();
        look = next.look;
        readPalette();
        draw = true;
      }
      if (changed('theme')) {
        readTheme();
        draw = true;
      }
      if (changed('tip')) was.tip?.destroy();
      if (changed('depthHandle') || changed('rows') || changed('handleGap')) draw = true;
      if (changed('clickRows')) {
        rowHover = null;
        schedule(false);
      }
      if (changed('marks')) draw = true;
      // the size and arrangement: drawn again if the layout moved (and the ticks, drawn or not, whatever it did)
      if ((['marks', 'maxHeight', 'align', 'inset', 'aspect', 'funnel', 'ticks'] as const).some(changed)) relayout(draw || changed('ticks'));
      else if (draw) schedule();
    },
    layout() {
      relayout();
    },
    refreshTheme() {
      readTheme();
      relayout(true);
    },
    measure() {
      return { top: TOP, bottom: BOTTOM, aspect: aspect(), funnel: funnelOn, width: TW, height: H };
    },
    colorOf(c) {
      const s = stepAt(cur, c.a, c.b - c.a);
      return s < 0 ? null : colorIn(cssIn(palettes, cur), s);
    },
    hasGaps() {
      return stepsOf(cur).includes(NONE);
    },
    isOwnClick(e) {
      const t = e.target as Node | null;
      if (!t) return false;
      if (t === tri) return rowLabelAt(e.clientX, e.clientY) !== null || !!pick(e.clientX, e.clientY, hover) || performance.now() - opened < 600;
      if (t === grip) return true;
      return tl.contains(t) && (ours.includes(t as Element) || t === tl);
    },
    on(type, f) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      const g = f as Listener;
      set.add(g);
      return () => void set.delete(g);
    },
    destroy() {
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      if (sizeFrame) cancelAnimationFrame(sizeFrame);
      cancelHold();
      fillWatch?.disconnect();
      sizes.disconnect();
      for (const f of cleanups) f();
      for (const el of ours) el.remove();
      opt.tip?.destroy();
      for (const el of made) el.remove();
      boxClasses.forEach(([el, cls], i) => el.classList.remove(...cls.filter((c) => !hostClasses[i].includes(c))));
      st.style.height = '';
      pixelBuffer = null;
    },
  };
  return api;
}
