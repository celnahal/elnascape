// The pure part of elnascape: what a scape is made of, its colours and its geometry. No DOM, no
// window: safe to import at build time in Node (the SVG renderer, src/svg.ts) as well as in a browser.
//
// A scape is every stretch of a series' consecutive periods, as a triangle. The top row is the single
// periods; each row down is a stretch one period longer; the point at the bottom is the whole series.
// Inside a triangle of n periods, periods are counted from its first: the cell (i, k) is the stretch of
// k + 1 periods that starts at period i. Cells are stored row by row (k = 0 first), each row left to
// right. Each cell has a place, a number from 0 (last) to 1 (first), or none; the place is drawn as a
// colour on a two-sided palette. How a place is worked out (a rank among peers, a percentile among
// every stretch as long, any statistic) is the host's business, not the component's.
//
// Ported from the Seasonscape of sports.elnahal.com (2026-12-08), whose palettes, scales and colour
// arithmetic are reproduced exactly here, so that a host drawing through this package looks the same.

// ------------------------------------------------------------------------------------------- series

/**
 * What every series has: its periods, numbered as the host likes (years, game numbers, bars of
 * music), consecutively, its marked periods and its name.
 */
interface SeriesBase {
  /** The first and last period, inclusive. */
  readonly first: number;
  readonly last: number;
  /** Periods marked on the top row and the timeline (a title won, say): with a dot, or as the scape's `marks` option says. */
  readonly marks?: ReadonlyArray<number | Mark>;
  /** A name for the series, for its accessible label (the host's `labels.name` may say more). */
  readonly name?: string;
}

/**
 * A series with a place for each stretch: what every picture in this package draws, from last to
 * first on a two-sided palette. (A CategorySeries is the other kind.)
 */
export interface Series extends SeriesBase {
  /**
   * The place of the stretch of k + 1 periods that starts at period `first + i`: 0 (last) to 1
   * (first), or null for a stretch with no place (drawn in the palette's `gap` colour). Called once
   * per cell and look; the result is cached per series object until `placesChanged()`.
   */
  place(i: number, k: number): number | null;
}

/**
 * A series with a category for each stretch: who led it, say, or which key it was in.
 * Each category is drawn in a colour of its own (the look's `categories`), paler where it is only a
 * little ahead, if the host says how far (`strength`).
 */
export interface CategorySeries extends SeriesBase {
  /**
   * The category of the stretch of k + 1 periods that starts at period `first + i`: an index into
   * the look's category colours, 0 for the first (one past them, or more, is drawn as any other), or
   * null for a stretch with none (drawn in the gap colour). Called once per cell and look; cached as
   * `place` is.
   */
  category(i: number, k: number): number | null;
  /**
   * How far ahead the stretch's category is: 1 (or left out, or null) its full colour, toward 0 paler,
   * to the palette's `ground` at 0. Asked with `category`, and cached with it.
   */
  strength?(i: number, k: number): number | null;
  readonly place?: undefined;
}

/** Either kind of series: what the scape, thumbnails and the SVG draw. */
export type AnySeries = Series | CategorySeries;

/** Whether a series' stretches have categories (a CategorySeries) rather than places. */
export const isCategorical = (s: AnySeries): s is CategorySeries => typeof (s as Partial<CategorySeries>).category === 'function';

/** A marked period. `strong` is kept for hosts that tell two kinds apart; it is drawn the same today. */
export type Mark = { readonly period: number; readonly strong?: boolean };

/** How many periods a series has. */
export const lengthOf = (s: Pick<Series, 'first' | 'last'>): number => s.last - s.first + 1;

/** How many cells a triangle of n periods has. */
export const cellCount = (n: number): number => (n * (n + 1)) / 2;

/** Where the cell (i, k) of a triangle of n periods is stored, row by row. */
export const cellIndex = (n: number, i: number, k: number): number => k * n - (k * (k - 1)) / 2 + i;

/** The periods a series marks, as numbers. */
export function markedPeriods(s: AnySeries): number[] {
  return (s.marks ?? []).map((m) => (typeof m === 'number' ? m : m.period));
}

/** Where a rank among `of` falls as a place: 1 for first, 0 for last, 0.5 for a field of one. */
export const standing = (rank: number, of: number): number => (of > 1 ? (of - rank) / (of - 1) : 0.5);

// Small numbers packed one character each, as the sports site packs its pages' data: '0' + the number
// ('0' itself meaning none), 0 to 78 the characters '0' to '~'; past 78 they go on from '¡' (U+00A1),
// over the control characters. Up to 999. Offered to hosts that keep their places small on the wire.
const BASE = 48;
const HIGH = 0xa1 - 79;
/** Numbers from 0 to 999 as a string of one character each. */
export const encodeSmall = (values: ArrayLike<number>): string => {
  let s = '';
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!(v >= 0 && v < 1000)) throw new Error(`cannot encode ${v}`);
    s += String.fromCharCode(v < 79 ? BASE + v : HIGH + v);
  }
  return s;
};
/** The number at i of a string made by encodeSmall. */
export const smallAt = (s: string, i: number): number => {
  const c = s.charCodeAt(i);
  return c < 127 ? c - BASE : c - HIGH;
};

// ------------------------------------------------------------------------------------------ geometry

/** The triangle's height over its width (a picture's cells are 10 wide and 8 high). */
export const ASPECT = 0.8;
/** The funnel from the timeline down to the period labels, when the timeline sits above the triangle. */
export const FUNNEL = 30;
/** The band of period labels above the triangle. */
export const LABELS = 20;
/** The room under the triangle. */
export const BOTTOM = 6;
/** The room the rows' labels ("10 periods") want on the triangle's left, where it is not centred. */
export const ROW_ROOM = 60;

// --------------------------------------------------------------------------------------------- marks

/**
 * A marked period's shape, a host's own: path data (an SVG path's `d`) in a box whose top left corner
 * is 0, 0, standing on a line across it. The middle of the box goes over the middle of the period.
 */
export type MarkShape = {
  /** How wide the box is, in the paths' units: the room the mark takes beside another, so a little more than is drawn. */
  readonly box: number;
  /** The line it stands on, this far down from the box's top. A mark's height is from the top to here. */
  readonly foot: number;
  /** Filled. */
  readonly fill?: string;
  /** Stroked, `width` wide, in the same colour. */
  readonly line?: string;
  /** Default 1. */
  readonly width?: number;
};

/** How the live scape draws the marked periods (its `marks` option). Heights and distances in CSS pixels. */
export type MarkOptions = {
  /** The package's dot (the default), or a shape of the host's own. The timeline's marks take it too. */
  readonly shape?: 'dot' | MarkShape;
  /**
   * Where they are on the triangle: in their periods' cells along its top row (the default), or standing on its
   * top edge, over them, where they come up near the period pointed at.
   */
  readonly on?: 'cells' | 'edge';
  /** On the edge, as tall as a period is wide, but no less than this ... */
  readonly least?: number;
  /** ... and no more than this. */
  readonly most?: number;
  /** On the edge, how tall the mark of the period pointed at comes up to be. 0: they stay as they are. */
  readonly grown?: number;
  /** On the edge, how far from the period pointed at the others still come up, the less the further; at most NEAR_SHARE of the triangle's width. */
  readonly near?: number;
};

/** The marks' heights on the edge, and how far they come up, unless told otherwise (CSS px). */
export const MARKS = { least: 9, most: 15, grown: 26, near: 80 } as const;
/** The most of the triangle's width the marks come up over, either side of the period pointed at. */
export const NEAR_SHARE = 0.14;
/** How far over the edge a mark that has moved aside stands, for the line down to its own period (CSS px). */
export const MARK_LIFT = 5;

export type MarkSizes = { least: number; most: number; grown: number; near: number };
/** The marks' sizes, whole: the host's, else the package's own. */
export function markSizes(o: MarkOptions = {}): MarkSizes {
  const size = (v: number | undefined, otherwise: number) => (v !== undefined && Number.isFinite(v) ? Math.max(0, v) : otherwise);
  const least = size(o.least, MARKS.least);
  return { least, most: Math.max(least, size(o.most, MARKS.most)), grown: size(o.grown, MARKS.grown), near: size(o.near, MARKS.near) };
}

/**
 * The band above the triangle (`measure().top`), for a host that works out its page before the scape is
 * made: the period labels, the funnel where there is one, and room for marks that stand on the edge.
 */
export function bandAbove(funnel: boolean, marks?: MarkOptions): number {
  const band = funnel ? FUNNEL + LABELS : LABELS;
  if (marks?.on !== 'edge') return band;
  const { most, grown } = markSizes(marks);
  return Math.ceil(Math.max(band, LABELS + most, Math.max(most, grown) + MARK_LIFT + 3));
}

/**
 * The line around a triangle, as points [key, row] around it from its top left corner. The key is
 * how far along the top, in half-periods (2 × the period); the row, how far down, in rows. The triangle
 * is the stretches of the periods a to b (b not included; fractions while a camera moves), down to
 * those `depth` periods long (a cut, the longer ones left out; fractions while the cut moves).
 *
 * Diamonds end in a point; cut, in a zigzag, the lower sides of the last row's diamonds. (In the grid
 * of first period s by last period e, where the stretch of k + 1 periods from y is the square from
 * (y, y + k) to (y + 1, y + k + 1), the cut is a staircase, e = floor(s) + depth; turned 45 degrees,
 * as the diamonds are, a point (s, e) is at key s + e, row e - s.) Bricks go down each side in steps,
 * then along the last row's foot. Hexagons go down each side in a sawtooth (each row's outer side,
 * then its lower slant), then along the last row's lower slants, a zigzag, to a point where one
 * stretch is left (hexagonCorners).
 */
export function outlineOf(shape: Shape, a: number, b: number, depth = Infinity): [number, number][] {
  const m = b - a;
  const cut = depth < m;
  const points: [number, number][] = [
    [2 * a, 0],
    [2 * b, 0],
  ];
  if (shape === 'diamonds') {
    if (!cut) {
      points.push([a + b, m]);
      return points;
    }
    const at = (s: number, e: number): [number, number] => [s + e, e - s];
    // the staircase from the left side to the right, then taken backwards from the top right corner
    const f = Math.floor(a);
    const stair = [at(a, f + depth)];
    for (let j = f; ; j++) {
      stair.push(at(j + 1, j + depth));
      if (j + depth + 1 >= b) {
        stair.push(at(j + 1, b));
        break;
      }
      stair.push(at(j + 1, j + depth + 1));
    }
    return points.concat(stair.reverse());
  }
  const rows = Math.ceil(Math.min(m, depth) - 1e-6);
  const foot = cut ? depth : rows;
  if (shape === 'hexagons') return hexagonOutline(points, a, b, rows, foot);
  for (let k = 0; k < rows; k++) {
    points.push([2 * b - k, k + 1 < rows ? k + 1 : foot]);
    if (k + 1 < rows) points.push([2 * b - k - 1, k + 1]);
  }
  points.push([2 * a + rows - 1, foot]);
  for (let k = rows - 1; k > 0; k--) {
    points.push([2 * a + k, k]);
    points.push([2 * a + k - 1, k]);
  }
  return points;
}

/**
 * The rest of the triangle's line under a cut at `depth` (outlineOf): from where the cut meets its
 * right side, down to its foot and up its left side to where the cut meets that, as points [key, row]
 * (not closed: the cut's own line is outlineOf's). Empty where there is no cut.
 */
export function outlineUnder(shape: Shape, a: number, b: number, depth: number): [number, number][] {
  if (!(depth < b - a)) return [];
  const band = outlineOf(shape, a, b, depth);
  const rows = Math.ceil(depth - 1e-6);
  // where the cut meets each side: the diamonds' zigzag's ends; the corners of the last row of bricks shown
  // (hexagons': the last row shown's lower corners on each side, where its zigzag begins and ends)
  const T = HEX_SLANT;
  const right: [number, number] = shape === 'diamonds' ? band[2] : shape === 'hexagons' ? [2 * b - rows + 1, Math.max(rows - 1, depth - T)] : [2 * b - rows + 1, depth];
  const left: [number, number] = shape === 'diamonds' ? band[band.length - 1] : shape === 'hexagons' ? [2 * a + rows - 1, Math.max(rows - 1, depth - T)] : [2 * a + rows - 1, depth];
  const points = [right, ...outlineOf(shape, a, b).filter(([, row]) => row >= depth), left];
  return points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
}

/**
 * How far up a row hexagons reach (since 0.2.0): their slanted tops and bottoms each take this much of
 * a row's height, their upright sides the rest. 0 would be bricks, 1 diamonds; a third makes them
 * regular where a row is √3/2 of a period high, and near enough at ASPECT (sides 0.57 and 0.53 of a
 * period).
 */
export const HEX_SLANT = 1 / 3;

/**
 * The corners of the hexagon of the stretch of k + 1 periods from y, as points [key, row] (outlineOf's)
 * clockwise from its top: its top at row k - HEX_SLANT (the top row's poke above the edge is cut off
 * where it is drawn), its upper corners at row k, where a brick's top corners would be, its lower
 * corners at row k + 1 - HEX_SLANT, and its bottom at row k + 1, where the two stretches a period
 * longer have their upper corners. Its upper sides
 * are shared with the two stretches a period shorter (the one that starts with it on the left, the
 * one that ends with it on the right), its upright sides with the stretches as long either side, its
 * lower sides with the two a period longer. Written (j + 1) - T throughout, so that a corner shared by
 * two rows is the same number in both.
 */
export function hexagonCorners(y: number, k: number): [number, number][] {
  const T = HEX_SLANT;
  const key = 2 * y + k;
  return [
    [key + 1, k - T],
    [key + 2, k],
    [key + 2, k + 1 - T],
    [key + 1, k + 1],
    [key, k + 1 - T],
    [key, k],
  ];
}

/**
 * The stretch of a point among hexagons, or null above the top edge: u periods along the top from
 * period 0, r rows down. Between a row's upper and lower corners, the row's; in the zigzag between its
 * lower corners and its bottoms, the row's where the point is inside its lower sides, else the row's
 * under it (whose upper sides those are). The stretch may be past the periods shown: the caller
 * checks.
 */
export function hexagonAt(u: number, r: number): { y: number; k: number } | null {
  if (!(r >= 0)) return null;
  const T = HEX_SLANT;
  const k = Math.floor(r);
  const w = u - k / 2; // (row k's stretches are [y, y + 1) in w)
  const z = (r - k - (1 - T)) / T; // how far down the zigzag, 0 to 1 (below 0: above it)
  if (z <= 0) return { y: Math.floor(w), k };
  const f = w - Math.floor(w);
  if (Math.abs(f - 0.5) <= (1 - z) / 2) return { y: Math.floor(w), k };
  return { y: Math.floor(w - 0.5), k: k + 1 };
}

/**
 * Hexagons' outline after its top edge (outlineOf's points so far): down the right side, a row at a
 * time, its upright side then its lower slant; along the last row's lower slants (to `foot`, the cut
 * while it glides), and up the left side.
 */
function hexagonOutline(points: [number, number][], a: number, b: number, rows: number, foot: number): [number, number][] {
  const T = HEX_SLANT;
  const last = rows - 1;
  // the last row's corners and bottoms, at its foot (a cut gliding between rows moves them with it)
  const lower = Math.max(last, foot - T);
  for (let k = 0; k < last; k++) {
    points.push([2 * b - k, k + 1 - T]);
    points.push([2 * b - k - 1, k + 1]);
  }
  points.push([2 * b - last, lower]);
  // the zigzag along the foot: its bottoms evenly from the right's to the left's (at rest, a period apart)
  const right = 2 * b - last - 1;
  const left = 2 * a + last + 1;
  const n = Math.max(0, Math.round((right - left) / 2));
  for (let j = 0; j <= n; j++) {
    const at = n ? right + ((left - right) * j) / n : (right + left) / 2;
    if (j) points.push([at + (right - left) / n / 2, lower]);
    points.push([at, foot]);
  }
  points.push([2 * a + last, lower]);
  for (let k = last - 1; k >= 0; k--) {
    points.push([2 * a + k + 1, k + 1]);
    points.push([2 * a + k, k + 1 - T]);
  }
  return points;
}

// -------------------------------------------------------------------------------------------- colour
//
// A look is a scale (how a place becomes a point on the colours), a palette and a shape (how a stretch
// is drawn). A palette is two arms of colours around a middle, five an arm or so, for a light page and a
// dark one, and a colour for a stretch with no place (`gap`; one for both pages, or one for each), chosen
// to read as an obvious hole, far from all of them. A middle near the page's own colour says "nothing
// to see", and its arms run away from the page to the strongest colours at their ends. On the other kind
// of page the same colours say the reverse: a white middle glares on a dark page, where dark ends fade.
// Every scape is ringed in a thin line (EDGE), so that a middle like the page still sits inside a shape.

/** A two-sided palette's colours: the middle, then each arm outward from it to its end. */
export type Ramp = { readonly mid: string; readonly good: readonly string[]; readonly bad: readonly string[] };
/**
 * A palette's colour for a stretch with nothing to show, a hole: one for both pages, or (since 0.4.0)
 * one for each. A hole has to stand off the colours around it and off the page, and where a palette's
 * middle is the page's own colour, no one colour does both on a light page and on a dark one.
 */
export type Gap = string | { readonly light: string; readonly dark: string };
/** A palette: its colours on a light page and on a dark one, and its colour for a stretch with no place. */
export type Palette = { readonly light: Ramp; readonly dark: Ramp; readonly gap: Gap };

/**
 * Red–white–blue: ColorBrewer's RdBu in eleven classes (Cynthia Brewer, colorbrewer2.org, Apache
 * License 2.0), dark red through near-white to navy, a tenth of the places per colour; the colours of
 * the chart the Seasonscape is a homage to. The same on either page, and made for a light one: on a
 * dark page its middle is the brightest thing there (17 to 1) and its ends the faintest (1.4 to 1).
 */
const RDBU: Ramp = {
  mid: '#f7f7f7',
  good: ['#d1e5f0', '#92c5de', '#4393c3', '#2166ac', '#053061'],
  bad: ['#fddbc7', '#f4a582', '#d6604d', '#b2182b', '#67001f'],
};

/**
 * Red–black–blue: Red–white–blue's hues for a dark page, computed in OKLCH (red at hue 27, blue at
 * 255), the middle black at lightness 0.15 and each arm rising to a bright end, about 0.12 a step; as
 * wide a range as Red–white–blue's. The same on either page, and made for a dark one.
 */
const RBB: Ramp = {
  mid: '#0b0b0b',
  good: ['#1a3658', '#255691', '#3778c8', '#569df6', '#83c1ff'],
  bad: ['#56231f', '#8c342e', '#c14b43', '#f06c61', '#ff978b'],
};

/**
 * Red and blue for either page (since 0.5.0): on a light page Red–white–blue without its navy, on a dark
 * one Red–black–blue without its palest red. With them, each has its two ends equally dark, or equally
 * bright, told apart by hue alone; without them, the last is the darker on both pages.
 */
const RB_LIGHT: Ramp = { ...RDBU, good: RDBU.good.slice(0, -1) };
const RB_DARK: Ramp = { ...RBB, bad: RBB.bad.slice(0, -1) };

/**
 * Black–white–gold (the sports site's "Pittsburgh"): black for the last, gold for the first, through
 * white. The grey arm is ColorBrewer's RdGy (Apache License 2.0); the gold arm is computed in OKLCH, its
 * middle class at lightness 0.815, chroma 0.16, hue 81, going on to an old gold at 0.65 for the best.
 * On a dark page (since 0.5.0; before, the same white middle) both rise from near-black: the last to a
 * plain mid grey, stopped short so that it stays well under the first, a bright gold.
 */
const GOLD = ['#f6e7bb', '#f7d179', '#f7b626', '#e09c00', '#be810a'];
const BWG_LIGHT: Ramp = { mid: '#f7f7f7', good: GOLD, bad: ['#e0e0e0', '#bababa', '#878787', '#4d4d4d', '#1a1a1a'] };
const BWG_DARK: Ramp = {
  mid: '#0b0b0b',
  good: ['#441e00', '#784000', '#ab6b00', '#d99b00', '#ffd247'],
  bad: ['#242424', '#393939', '#505050', '#676767', '#808080'],
};

/**
 * Orange–grey–blue, the package's own (2026-12-08, redrawn for 0.5.0): two arms around a neutral grey
 * middle near the page's own colour, so that the middle reads as "neither". Blue and orange are the pair
 * least confused by colour-blind readers. Computed in OKLCH, each arm steady in lightness and bending a
 * little in hue: on a light page from sand (hue 78) to a full orange (44), short of brown, and from sky
 * (225) to navy (263); on a dark page from a dark rust (38) to orange (50), short of peach, and from
 * slate blue (262) to a pale sky (236). The blue arm goes further
 * from the page than the orange on both pages, so that the two ends differ in lightness too: the ends
 * are 39 apart on a light page and 29 on a dark one (OKLab ΔE × 100), and at least 28.6 and 24.3 under
 * simulated protanopia and deuteranopia. (Until 0.5.0 they were 25 and 21 apart, and nearly equal in
 * grey.) The orange end is 3.9 to 1 against a white page, 6.6 to 1 against a near-black one.
 */
const OGB_LIGHT: Ramp = {
  mid: '#f1f1f1',
  good: ['#c0dde9', '#81bde0', '#4493d0', '#2160ab', '#163372'],
  bad: ['#eddbc1', '#f0c18e', '#f3a05b', '#ea7c31', '#d65c19'],
};
const OGB_DARK: Ramp = {
  mid: '#2b2b2b',
  good: ['#314770', '#3866a7', '#438ad1', '#60afed', '#94d4fb'],
  bad: ['#5f3123', '#884125', '#b05225', '#d66622', '#f57a23'],
};

/**
 * The palettes this package ships, by name. A host may pass a Palette of its own instead of a name.
 * Orange–grey–blue is the package's own default. It, red-blue and black-white-gold are each for a light
 * page and a dark one; red-white-blue and red-black-blue are one set of colours for both, the first made
 * for a light page and the second for a dark one.
 */
export const PALETTES = {
  'orange-grey-blue': { light: OGB_LIGHT, dark: OGB_DARK, gap: { light: '#000000', dark: '#ffffff' } },
  'red-blue': { light: RB_LIGHT, dark: RB_DARK, gap: { light: '#000000', dark: '#ffffff' } },
  'red-white-blue': { light: RDBU, dark: RDBU, gap: '#000000' },
  'red-black-blue': { light: RBB, dark: RBB, gap: '#ffffff' },
  'black-white-gold': { light: BWG_LIGHT, dark: BWG_DARK, gap: { light: '#1e2a8c', dark: '#ffffff' } },
} as const satisfies Record<string, Palette>;
export type PaletteName = keyof typeof PALETTES;

/**
 * A category series' colours on one page: a colour for each category, in the order of
 * the series' category numbers; a colour for any other (a category number past them); and the ground
 * a category pales toward where it is only a little ahead (its strength toward 0).
 */
export type CategoryRamp = { readonly colors: readonly string[]; readonly other: string; readonly ground: string };
/** A category palette: its colours on a light page and on a dark one, and its colour for a stretch with none. */
export type CategoryPalette = { readonly light: CategoryRamp; readonly dark: CategoryRamp; readonly gap: Gap };

/** How many steps of strength a category is drawn in, from its ground (0) to its full colour. */
export const STRENGTHS = 16;
/** The most colours a category palette may have (besides `other`): so many, by STRENGTHS, fit a byte. */
export const MAX_CATEGORIES = 14;

/**
 * Eight, the package's own category palette (2026-12-11): the eight hues of the dataviz skill's
 * validated categorical palette, in its order, stepped for a light page and for a dark one. In a scape
 * any two categories can touch, so every pair counts, not only neighbours in a list: the first three
 * (blue, orange, aqua) are told apart pair by pair under simulated protanopia and deuteranopia (OKLab
 * ΔE × 100 at least 12.6) and by every reader (at least 19.4), on both pages; past three, no four of
 * the eight are, whatever their order. A host with more than three leans on lines between them
 * (`look.lines`) and its own words. Any other is a grey 15 apart from every colour and from the
 * ground; the ground is a neutral grey near the page's, so that a category only a little ahead reads
 * as "neither". A stretch with none is black on a light page, white on a dark one.
 */
const EIGHT: CategoryPalette = {
  light: {
    colors: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
    other: '#b7b7b7',
    ground: '#e8e8e8',
  },
  dark: {
    colors: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
    other: '#5e5e5e',
    ground: '#353535',
  },
  gap: { light: '#000000', dark: '#ffffff' },
};

/** The category palettes this package ships, by name. A host may pass a CategoryPalette of its own instead. */
export const CATEGORY_PALETTES = { eight: EIGHT } as const satisfies Record<string, CategoryPalette>;
export type CategoryPaletteName = keyof typeof CATEGORY_PALETTES;

/**
 * How a place becomes a point on the colours, from -1 (last) through 0 (the middle) to 1 (first).
 * - linear: straight along the places, the colours blended between the palette's.
 * - eleven: the same in eleven even steps: the ends the top and bottom 5%, the middle colour the middle
 *   tenth. Where an arm has five colours, the steps are the palette's own colours; where it has more or
 *   fewer, blends of them.
 */
export type Scale = 'linear' | 'eleven';
export const SCALES: readonly Scale[] = ['linear', 'eleven'];

/**
 * How each stretch is drawn: diamonds, the grid of first period by last period turned 45 degrees (the
 * stretches that start together run down to the right, those that end together down to the left);
 * bricks, each row a period longer and shifted half a brick; or hexagons (since 0.2.0), between the
 * two: laid out as bricks, with slanted tops and bottoms as diamonds have (HEX_SLANT), so that each
 * stretch shares a side with all six of its neighbours.
 */
export type Shape = 'diamonds' | 'bricks' | 'hexagons';
export const SHAPES: readonly Shape[] = ['diamonds', 'bricks', 'hexagons'];

/**
 * Lines along the cells' edges, between stretches that differ:
 * - true: of a category series, where the category changes; of a place series, where the place
 *   crosses the middle (0.5: its two sides, which are two categories of a kind).
 * - a list of places: of a place series, where the place crosses any of them (a category series
 *   draws them as for true).
 * A stretch with no place (or no category) differs from every other. There is no line along the
 * triangle's own edge. Their colour and width are CSS (--elnascape-lines, --elnascape-lines-width).
 */
export type Lines = boolean | readonly number[];

/**
 * How a picture is drawn: a scale, a palette and a shape for a place series; category colours for a
 * category series (`categories`, default 'eight'); and lines between stretches that differ
 * (`lines`, default none).
 */
export type Look = {
  readonly scale: Scale;
  readonly palette: PaletteName | Palette;
  readonly shape: Shape;
  readonly categories?: CategoryPaletteName | CategoryPalette;
  readonly lines?: Lines;
};
/** The look every picture draws unless told otherwise. */
export const DEFAULT_LOOK: Look = { scale: 'linear', palette: 'orange-grey-blue', shape: 'diamonds' };

export type Theme = 'light' | 'dark';

/**
 * The line around a scape where no CSS reaches (the static SVG, a thumbnail with no
 * --elnascape-edge or --elnascape-axis above it): a neutral grey for each page, so that a middle as
 * light (or dark) as the page still sits inside a shape.
 */
export const EDGE: Record<Theme, string> = { light: '#c4c4c4', dark: '#4a4a4a' };

/** A look's palette, by name or as given. */
export const paletteOf = (look: Pick<Look, 'palette'>): Palette =>
  typeof look.palette === 'string' ? PALETTES[look.palette] : look.palette;

/** A look's category palette, by name or as given ('eight' if none). */
export const categoriesOf = (look: Pick<Look, 'categories'>): CategoryPalette => {
  const c = look.categories ?? 'eight';
  return typeof c === 'string' ? CATEGORY_PALETTES[c] : c;
};

/** A palette's colour for a stretch with nothing to show, on one page (of either kind of palette). */
export const gapOf = (palette: { readonly gap: Gap }, theme: Theme): string =>
  typeof palette.gap === 'string' ? palette.gap : palette.gap[theme];

/**
 * Where a look draws lines on a place series: the places it crosses, in order (true: the middle), or
 * null for none.
 */
export function lineLevels(look: Pick<Look, 'lines'>): number[] | null {
  const l = look.lines;
  if (!l) return null;
  if (l === true) return [0.5];
  const levels = l.filter((p) => Number.isFinite(p)).sort((x, y) => x - y);
  return levels.length ? levels : null;
}

const sameLines = (a: Lines | undefined, b: Lines | undefined): boolean => {
  if (!a || !b || a === true || b === true) return (a || false) === (b || false);
  return a.length === b.length && a.every((p, i) => p === b[i]);
};

export const sameLook = (a: Look, b: Look): boolean =>
  a.scale === b.scale &&
  a.palette === b.palette &&
  a.shape === b.shape &&
  (a.categories ?? 'eight') === (b.categories ?? 'eight') &&
  sameLines(a.lines, b.lines);

/** Where a place (0 last, 1 first) falls on the colours: -1 last, 0 the middle, 1 first. */
export function scaleOf(scale: Scale, p: number): number {
  const x = 2 * p - 1;
  // the nearest of the eleven; a place on an edge goes outward, on either side alike (the hair keeps
  // 0.45 and 0.55, which floating point puts a hair inside and outside, from going different ways)
  return scale === 'eleven' ? (Math.sign(x) * Math.round(5 * Math.abs(x) + 1e-9)) / 5 : x;
}

/** The eleven steps' edges, as places (0 last, 1 first): the ends a twentieth each, the others a tenth. */
export const STEP_EDGES = [0, 0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1] as const;

/** How many colours the browser draws a look with: 61, so that each colour of an arm of five lands on one. */
export const COLOR_STEPS = 61;

/** The colour (0 to steps - 1) of a point on the scale (-1 to 1). */
export const colorIndex = (s: number, steps = COLOR_STEPS): number => Math.round(((s + 1) / 2) * (steps - 1));

type Lab = [number, number, number];
export type RGB = [number, number, number];
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLin = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function hexToLab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToRgb([L, a, b]: Lab): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.round(Math.min(1, Math.max(0, fromLin(c))) * 255)) as RGB;
}

/** The point `y` (0 to 1) of the way along anchors, in OKLab, an equal share of the way per anchor. */
function along(anchors: Lab[], y: number): Lab {
  const seg = anchors.length - 1;
  const t = y * seg;
  const j = Math.min(seg - 1, Math.floor(t));
  const f = t - j;
  return anchors[j].map((v, c) => v + (anchors[j + 1][c] - v) * f) as Lab;
}

/** A two-sided palette's colours, as lookColors. */
export function rampColors(c: Ramp, steps = COLOR_STEPS): RGB[] {
  const good = [c.mid, ...c.good].map(hexToLab);
  const bad = [c.mid, ...c.bad].map(hexToLab);
  const out: RGB[] = [];
  for (let i = 0; i < steps; i++) {
    const s = -1 + (2 * i) / (steps - 1);
    out.push(labToRgb(along(s >= 0 ? good : bad, Math.abs(s))));
  }
  return out;
}

/**
 * A look's colours on one page, each [r, g, b] in 0-255: `steps` of them from last (index 0) to first,
 * index i standing for the point -1 + 2i / (steps - 1) on the scale, so that a palette of eleven's
 * colours fall a tenth of the places apart. Both scales draw from the same colours.
 */
export function lookColors(look: Pick<Look, 'palette'>, theme: Theme, steps = COLOR_STEPS): RGB[] {
  return rampColors(paletteOf(look)[theme], steps);
}

export const rgbHex = ([r, g, b]: RGB): string => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
export const rgbCss = (c: RGB): string => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})`;

/** A legend's bar for a look: its colours from last (left) to first (right), as a CSS gradient. */
export function legendGradient(look: Look, theme: Theme): string {
  const colors = lookColors(look, theme).map(rgbHex);
  const at = (p: number) => colors[colorIndex(scaleOf(look.scale, p))];
  const pc = (p: number) => `${+(p * 100).toFixed(2)}%`;
  const stops =
    look.scale === 'eleven'
      ? STEP_EDGES.slice(1).map((p1, i) => `${at((STEP_EDGES[i] + p1) / 2)} ${pc(STEP_EDGES[i])} ${pc(p1)}`)
      : Array.from({ length: 13 }, (_, i) => at(i / 12));
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** No colour: a stretch with no place, in a table of colour steps. */
export const NONE = 255;

/**
 * Every cell of a series as a colour step (0, last, to steps - 1, first), row by row as cellIndex
 * stores them; NONE where a stretch has no place. `steps` is at most 255.
 */
export function colorSteps(s: Series, scale: Scale, steps = COLOR_STEPS): Uint8Array {
  const len = lengthOf(s);
  const out = new Uint8Array(cellCount(Math.max(0, len))).fill(NONE);
  for (let k = 0; k < len; k++) {
    for (let i = 0; i + k < len; i++) {
      const p = s.place(i, k);
      if (p === null || p === undefined || Number.isNaN(p)) continue;
      out[cellIndex(len, i, k)] = colorIndex(scaleOf(scale, Math.min(1, Math.max(0, p))), steps);
    }
  }
  return out;
}

/** A look's colours as CSS, each step's, then its palette's colour for a stretch with no place (at index `steps`). */
export function lookCss(look: Look, theme: Theme, steps = COLOR_STEPS): string[] {
  return [...lookColors(look, theme, steps).map(rgbCss), gapOf(paletteOf(look), theme)];
}

// ---------------------------------------------------------------------------------------- categories
//
// A category series' cells are bytes too, so that every renderer draws both kinds the same way: the
// category's slot (its number, or `other` for one past the palette's colours) times STRENGTHS, plus its
// strength in STRENGTHS steps (0 the ground, STRENGTHS - 1 the full colour); NONE for none.

/** A palette's colours, checked: at most MAX_CATEGORIES. */
function rampOf(look: Pick<Look, 'categories'>, theme: Theme): CategoryRamp {
  const r = categoriesOf(look)[theme];
  if (r.colors.length > MAX_CATEGORIES) throw new Error(`a category palette has at most ${MAX_CATEGORIES} colours (and other); this one has ${r.colors.length}`);
  return r;
}

/** How many colours a look's category palette has (besides other): a category number this or past it is other. */
export const categoryCount = (look: Pick<Look, 'categories'>): number => rampOf(look, 'light').colors.length;

/**
 * Every cell of a category series as a byte, row by row as cellIndex stores them: its category's slot
 * (0 to `count`, `count` for any other) × STRENGTHS + its strength step; NONE where it has none.
 */
export function categorySteps(s: CategorySeries, count: number): Uint8Array {
  const len = lengthOf(s);
  const out = new Uint8Array(cellCount(Math.max(0, len))).fill(NONE);
  const top = STRENGTHS - 1;
  for (let k = 0; k < len; k++) {
    for (let i = 0; i + k < len; i++) {
      const c = s.category(i, k);
      if (c === null || c === undefined || !(c >= 0)) continue;
      const slot = Math.min(Math.floor(c), count);
      const v = s.strength ? s.strength(i, k) : null;
      const step = v === null || v === undefined || Number.isNaN(v) ? top : Math.round(Math.min(1, Math.max(0, v)) * top);
      out[cellIndex(len, i, k)] = slot * STRENGTHS + step;
    }
  }
  return out;
}

/** A colour `t` of the way from `ground` (0) to `color` (1), in OKLab. */
const toward = (ground: string, color: string, t: number): RGB => labToRgb(along([hexToLab(ground), hexToLab(color)], t));

/**
 * A look's category colours on one page, at a strength (1, the default, their full colours; toward 0
 * paler, to the ground): for a host's legend. `colors` in the order of the categories' numbers, then
 * `other`; `gap` for a stretch with none, on that page.
 */
export function categoryColors(look: Pick<Look, 'categories'>, theme: Theme, strength = 1): { colors: string[]; other: string; gap: string } {
  const r = rampOf(look, theme);
  const t = Math.min(1, Math.max(0, strength));
  return { colors: r.colors.map((c) => rgbHex(toward(r.ground, c, t))), other: rgbHex(toward(r.ground, r.other, t)), gap: gapOf(categoriesOf(look), theme) };
}

/** A look's category colours as CSS, for categorySteps' bytes: each slot at each strength, then the gap colour last. */
export function categoryCss(look: Pick<Look, 'categories'>, theme: Theme): string[] {
  const r = rampOf(look, theme);
  const out: string[] = [];
  for (const c of [...r.colors, r.other]) for (let j = 0; j < STRENGTHS; j++) out.push(rgbCss(toward(r.ground, c, j / (STRENGTHS - 1))));
  out.push(gapOf(categoriesOf(look), theme));
  return out;
}

/** A series' cells as bytes, of either kind, for a look: colorSteps or categorySteps. */
export const stepsFor = (s: AnySeries, look: Look): Uint8Array =>
  isCategorical(s) ? categorySteps(s, categoryCount(look)) : colorSteps(s, look.scale);

/** The CSS colours a series' bytes (stepsFor) index, on one page, the gap colour last: lookCss or categoryCss. */
export const cssFor = (s: AnySeries, look: Look, theme: Theme): string[] => (isCategorical(s) ? categoryCss(look, theme) : lookCss(look, theme));
