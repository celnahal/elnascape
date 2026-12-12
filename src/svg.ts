// A series' scape as a static SVG: for pages without scripts, for cards and previews, and for any
// picture made at build time. Pure (no DOM): run it in Node or a browser alike.
//
// Cells are 10 wide and 8 high, so a triangle is a little wider than it is tall, as the live one is.
// Colours come in `bins` (31 by default, so that each of a palette's eleven colours lands on one);
// neighbouring cells of one colour are drawn as one shape (along a row of bricks or hexagons, or of
// diamonds that end in the same period), and each colour is one path, so a hundred periods stay a few dozen
// kilobytes. With `colors: 'auto'`, light and dark follow the reader's system. A thin line goes around
// it, the picture a hair larger than the triangle to hold it.
//
// Safe to inline in a page (since 0.3.0): fixed colours are fills on the shapes themselves, with no
// <style>; 'auto' colours are classes in a <style>, which in a page are rules for the whole page, so
// with an `id` they are named after it (as the clip and the title are), and two pictures keep to
// their own. Without an `id`, 'auto' is for a picture used as a file or an <img>.
//
// With the sports site's own settings, renderSvg's output was byte for byte the site's seasonscapeSvg
// of before the package (checked when the package was made, 2026-12-08; the settings are the site's).

import {
  ASPECT,
  DEFAULT_LOOK,
  EDGE,
  HEX_SLANT,
  STRENGTHS,
  categoryColors,
  categoryCount,
  categorySteps,
  colorSteps,
  gapOf,
  isCategorical,
  lengthOf,
  lookColors,
  NONE,
  outlineOf,
  paletteOf,
  rgbHex,
  cellIndex,
  type Look,
  type AnySeries,
  type Theme,
} from './core.ts';
import { joinSegments, lineClasses, lineSegments } from './lines.ts';

const CW = 10;
/** How many strengths a category series' SVG draws each category in (fewer than the canvas's STRENGTHS: a smaller file). */
const SVG_STRENGTHS = 8;
/** The lines' colours where no CSS reaches: seams of a white page and of a dark one. */
const LINES: Record<Theme, string> = { light: '#ffffff', dark: '#1e1e1e' };

export type SvgOptions = {
  /** The look: its palette, scale and shape. Default DEFAULT_LOOK. */
  look?: Look;
  /** The picture's <title>, its accessible name. None if left out. */
  title?: string;
  /**
   * The picture's <desc>, its accessible description: what it shows, in words (the alt text a page
   * gives it, say). None if left out. With an `id`, named by aria-describedby, as the title is by
   * aria-labelledby.
   */
  desc?: string;
  /**
   * Colours for a light page, a dark one, or both by the reader's system ('auto', the default).
   * Fixed colours are drawn as fills on the shapes, with no <style>: safe to put inline anywhere.
   * 'auto' needs a <style> (for the dark page's rule); inline, give an `id` to keep its rules to it.
   */
  colors?: 'auto' | Theme;
  /** The line around the triangle. Default true. */
  outline?: boolean;
  /** The line's colour on a light page and on a dark one. Default EDGE. */
  edge?: Partial<Record<Theme, string>>;
  /** The triangle's height over its width. Default ASPECT (0.8: cells 10 wide and 8 high). */
  aspect?: number;
  /**
   * Crisp edges (shape-rendering: crispEdges): no hairline seams where two colours meet, but the
   * diamonds' slanted sides in steps. Default true; false draws them smooth.
   */
  crisp?: boolean;
  /** How many colours to draw a place series with. Default 31. (A category series: each category in 8 strengths.) */
  bins?: number;
  /** The colour of the look's lines (look.lines) on a light page and on a dark one. Default white and a near-black, as seams. */
  linesColor?: Partial<Record<Theme, string>>;
  /** The lines' width in screen pixels, whatever the picture's size. Default 1. */
  linesWidth?: number;
  /**
   * Only the periods from..to (inclusive) of the series: the stretches inside them, as the live
   * triangle shows a run of periods chosen on its timeline. Default the whole series.
   */
  range?: { from: number; to: number };
  /**
   * Labels along the top over the periods that are multiples of `every` (decades, say), in a band
   * `band` high (default 28) above the triangle.
   */
  ticks?: { every: number; label?: (period: number) => string; band?: number; size?: number; weight?: number | string; font?: string; color?: string };
  /**
   * A name for the picture, needed to put it inline in a page (where every id and every style rule is
   * the page's): the clip's id, the title's, the description's and, with 'auto' colours, the classes
   * the <style> colours by are made from it ('temps-c', 'temps-title', 'temps-desc', '.temps-b3'), so give each picture in a page
   * its own. A letter, then letters, digits, '-' and '_'. Default none (the id 'c', the classes
   * '.b0' to '.b31'): fine for a picture used as a file or an <img>.
   */
  id?: string;
};

/**
 * Diamonds in the grid of first period by last period, before it is turned: for each last period e of
 * the n from `from`, the cells (t, e) from t = 0 to e, a run of one colour as one parallelogram, in
 * one path per colour. `binAt(i, k)`: the colour of the stretch of k + 1 periods from i, or -1.
 */
function diamondPaths(n: number, from: number, bins: number, binAt: (i: number, k: number) => number): string[][] {
  // (in the grid of first period by last, whatever the aspect: the turn into a triangle sizes it)
  const paths: string[][] = Array.from({ length: bins }, () => []);
  for (let e = 0; e < n; e++) {
    let runBin = -1;
    let runStart = 0;
    const flush = (t: number) => {
      if (runBin >= 0) paths[runBin].push(`M${runStart} ${e}h${t - runStart}v1h-${t - runStart}z`);
      runBin = -1;
    };
    for (let t = 0; t <= e; t++) {
      const bin = binAt(from + t, e - t);
      if (bin === runBin) continue;
      flush(t);
      if (bin >= 0) {
        runBin = bin;
        runStart = t;
      }
    }
    flush(e + 1);
  }
  return paths;
}

/** Bricks, row by row: a run of one colour along a row as one rectangle. */
function brickPaths(n: number, from: number, bins: number, binAt: (i: number, k: number) => number, CH: number): string[][] {
  const paths: string[][] = Array.from({ length: bins }, () => []);
  for (let k = 0; k < n; k++) {
    let runBin = -1;
    let runStart = 0;
    let runLen = 0;
    const flush = () => {
      if (runBin >= 0) paths[runBin].push(`M${runStart * CW + k * (CW / 2)} ${k * CH}h${runLen * CW}v${CH}h-${runLen * CW}z`);
      runBin = -1;
      runLen = 0;
    };
    for (let i = 0; i + k < n; i++) {
      const bin = binAt(from + i, k);
      if (bin === runBin) {
        runLen++;
        continue;
      }
      flush();
      if (bin >= 0) {
        runBin = bin;
        runStart = i;
        runLen = 1;
      }
    }
    flush();
  }
  return paths;
}

/**
 * Hexagons, row by row: a run of one colour along a row as one shape, its tops a zigzag and its
 * bottoms another (the top row's tops are cut off by the picture's clip).
 */
function hexagonPaths(n: number, from: number, bins: number, binAt: (i: number, k: number) => number, CH: number): string[][] {
  const paths: string[][] = Array.from({ length: bins }, () => []);
  const T = HEX_SLANT;
  const f = (v: number) => +v.toFixed(4);
  const at = (key: number, row: number) => `${f((key * CW) / 2)} ${f(row * CH)}`;
  for (let k = 0; k < n; k++) {
    let runBin = -1;
    let runStart = 0;
    let runLen = 0;
    const flush = () => {
      if (runBin >= 0) {
        const k0 = 2 * runStart + k;
        let d = `M${at(k0, k)}`;
        for (let j = 0; j < runLen; j++) d += `L${at(k0 + 2 * j + 1, k - T)}L${at(k0 + 2 * j + 2, k)}`;
        d += `L${at(k0 + 2 * runLen, k + 1 - T)}`;
        for (let j = runLen - 1; j >= 0; j--) d += `L${at(k0 + 2 * j + 1, k + 1)}L${at(k0 + 2 * j, k + 1 - T)}`;
        paths[runBin].push(d + 'z');
      }
      runBin = -1;
      runLen = 0;
    };
    for (let i = 0; i + k < n; i++) {
      const bin = binAt(from + i, k);
      if (bin === runBin) {
        runLen++;
        continue;
      }
      flush();
      if (bin >= 0) {
        runBin = bin;
        runStart = i;
        runLen = 1;
      }
    }
    flush();
  }
  return paths;
}

const esc = (t: string) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

/** A series' scape as an SVG document (a string). */
export function renderSvg(series: AnySeries, options: SvgOptions = {}): string {
  const look = options.look ?? DEFAULT_LOOK;
  const BINS = options.bins ?? 31;
  const colors = options.colors ?? 'auto';
  const outline = options.outline ?? true;
  const len = lengthOf(series);
  const a = options.range?.from ?? series.first;
  const b = options.range?.to ?? series.last;
  if (!(len > 0)) throw new Error('a series needs at least one period');
  if (a < series.first || b > series.last || b < a) throw new Error(`${a}-${b} is outside the series' periods`);
  const n = b - a + 1;
  const from = a - series.first;

  // a place series in BINS colours; a category series in its categories (and any other) at SVG_STRENGTHS
  // strengths each; either way a stretch with none in the gap colour, after them
  const cats = isCategorical(series);
  const count = cats ? categoryCount(look) : 0;
  const colorBins = cats ? (count + 1) * SVG_STRENGTHS : BINS;
  const table = cats ? categorySteps(series, count) : colorSteps(series, look.scale, BINS);
  const binAt = (i: number, k: number) => {
    const s = table[cellIndex(len, i, k)];
    if (s === NONE) return colorBins;
    if (!cats) return s;
    const slot = Math.floor(s / STRENGTHS);
    return slot * SVG_STRENGTHS + Math.round(((s % STRENGTHS) * (SVG_STRENGTHS - 1)) / (STRENGTHS - 1));
  };
  const diamonds = look.shape === 'diamonds';
  const CH = +(CW * (options.aspect ?? ASPECT)).toFixed(4);
  const hexagons = look.shape === 'hexagons';
  const paths = diamonds
    ? diamondPaths(n, from, colorBins + 1, binAt)
    : hexagons
      ? hexagonPaths(n, from, colorBins + 1, binAt, CH)
      : brickPaths(n, from, colorBins + 1, binAt, CH);

  const id = options.id ?? '';
  if (id && !/^[A-Za-z][\w-]*$/.test(id)) throw new Error(`the id "${id}" must be a letter, then letters, digits, '-' and '_'`);
  const pre = id ? `${id}-` : '';
  const binColors = (theme: Theme): string[] => {
    if (!cats) return [...lookColors(look, theme, BINS).map(rgbHex), gapOf(paletteOf(look), theme)];
    const out: string[] = [];
    const at = Array.from({ length: SVG_STRENGTHS }, (_, j) => categoryColors(look, theme, j / (SVG_STRENGTHS - 1)));
    for (let slot = 0; slot <= count; slot++) for (const c of at) out.push(slot < count ? c.colors[slot] : c.other);
    out.push(at[0].gap);
    return out;
  };
  const light = binColors('light');
  const dark = binColors('dark');
  const fixed = colors === 'dark' ? dark : light;
  const edges = { ...EDGE, ...options.edge };
  const edgeColor = colors === 'dark' ? edges.dark : edges.light;
  // Fixed colours: fills on the shapes. 'auto': classes (named after the id, if any) in a <style>,
  // with a rule for a dark page. A palette the same on both pages needs no rule of its own for the
  // dark; the line around it always has one.
  const auto = colors === 'auto';
  const rule = (cs: string[]) => cs.map((c, bin) => (paths[bin].length ? `.${pre}b${bin}{fill:${c}}` : '')).join('');
  const themed = (linesRule: string) =>
    `@media (prefers-color-scheme:dark){${light.some((c, bin) => c !== dark[bin]) ? rule(dark) : ''}${outline ? `.${pre}e{stroke:${edges.dark}}` : ''}${linesRule}}`;
  const paint = (bin: number) => (auto ? `class="${pre}b${bin}"` : `fill="${fixed[bin]}"`);
  const cells = paths.map((p, bin) => (p.length ? `<path ${paint(bin)} d="${p.join('')}"/>` : '')).join('');
  const w = n * CW;
  const h = n * CH;
  const clip = `${pre}c`;
  const titleId = id && options.title !== undefined ? `${id}-title` : '';
  const descId = id && options.desc !== undefined ? `${id}-desc` : '';

  // the line: the triangle's three sides (diamonds), its steps (bricks, each row half a brick in), or
  // its sawtooth (hexagons, outlineOf's)
  let edge = `M0 0H${w}`;
  if (diamonds) edge += `L${w / 2} ${h}Z`;
  else if (hexagons) {
    const f = (v: number) => +v.toFixed(4);
    edge = outlineOf('hexagons', 0, n).map(([key, row], j) => `${j ? 'L' : 'M'}${f((key * CW) / 2)} ${f(row * CH)}`).join('') + 'Z';
  } else {
    for (let k = 0; k < n; k++) edge += `V${(k + 1) * CH}` + (k + 1 < n ? `H${w - ((k + 1) * CW) / 2}` : '');
    edge += `H${((n - 1) * CW) / 2}`;
    for (let k = n - 1; k > 0; k--) edge += `V${k * CH}H${((k - 1) * CW) / 2}`;
    edge += 'Z';
  }

  // the look's lines between stretches that differ (lines.ts), joined into runs, in the picture's units
  const cls = lineClasses(series, look, cats ? table : undefined);
  let linesD = '';
  if (cls) {
    const classAt = (y: number, k: number) => (y < from || k < 0 || y + k >= from + n ? -1 : cls[cellIndex(len, y, k)]);
    const fmt = (v: number) => +v.toFixed(4);
    for (const run of joinSegments(lineSegments(look.shape, from, from + n, n, classAt).flat())) {
      linesD += run.map(([key, row], j) => `${j ? 'L' : 'M'}${fmt(((key - 2 * from) * CW) / 2)} ${fmt(row * CH)}`).join('');
    }
  }
  const linesColor = { ...LINES, ...options.linesColor };
  const linesWidth = options.linesWidth ?? 1;
  const linesStroke = `stroke-width:${linesWidth}px;stroke-linecap:round;stroke-linejoin:round`;

  // labels along the top (decades, say), in a band above the triangle
  const ticks = options.ticks;
  const top = ticks ? (ticks.band ?? 28) : 0;
  let tickText = '';
  if (ticks) {
    const label = ticks.label ?? String;
    const parts: string[] = [];
    for (let y = a; y <= b; y++) if (y % ticks.every === 0) parts.push(`<text x="${(y - a + 0.5) * CW}" y="${top - 9}">${esc(label(y))}</text>`);
    const family = ticks.font ? ` font-family="${esc(ticks.font).replaceAll('"', '&quot;')}"` : '';
    tickText = `<g font-size="${ticks.size ?? 17}" font-weight="${ticks.weight ?? 600}"${family} fill="${ticks.color ?? '#6b7280'}" text-anchor="middle">${parts.join('')}</g>`;
  }

  // room for the line, a pixel or so wherever the picture is shown
  const m = outline ? +Math.max(1, w / 150).toFixed(2) : 0;
  const viewBox = `${-m} ${-m} ${w + 2 * m} ${top + h + 2 * m}`;
  const title = options.title === undefined ? '' : `<title${titleId ? ` id="${titleId}"` : ''}>${esc(options.title)}</title>`;
  const desc = options.desc === undefined ? '' : `<desc${descId ? ` id="${descId}"` : ''}>${esc(options.desc)}</desc>`;
  const role =
    titleId || descId ? ` role="img"${titleId ? ` aria-labelledby="${titleId}"` : ''}${descId ? ` aria-describedby="${descId}"` : ''}` : '';
  const style = auto
    ? `<style>${rule(light)}${outline ? `.${pre}e{fill:none;stroke:${edges.light};stroke-width:1px}` : ''}` +
      `${linesD ? `.${pre}l{fill:none;stroke:${linesColor.light};${linesStroke}}` : ''}${themed(linesD ? `.${pre}l{stroke:${linesColor.dark}}` : '')}</style>`
    : '';
  const shift = top ? ` transform="translate(0 ${top})"` : '';
  const body = diamonds
    ? // diamonds: the grid turned 45 degrees, the top row's upper halves cut off at the top edge
      `<clipPath id="${clip}"><rect width="${w}" height="${h}"/></clipPath>` +
      `<g clip-path="url(#${clip})"><g transform="matrix(${CW / 2} ${-CH} ${CW / 2} ${CH} 0 0)">${cells}</g></g>`
    : hexagons
      ? // hexagons: the top row's tops cut off at the top edge
        `<clipPath id="${clip}"><rect width="${w}" height="${h}"/></clipPath><g clip-path="url(#${clip})">${cells}</g>`
      : cells;
  const stroke = auto ? `class="${pre}e"` : `fill="none" stroke="${edgeColor}" stroke-width="1"`;
  const line = outline ? `<path ${stroke} d="${edge}" vector-effect="non-scaling-stroke" shape-rendering="geometricPrecision"/>` : '';
  const linesPaint = auto
    ? `class="${pre}l"`
    : `fill="none" stroke="${colors === 'dark' ? linesColor.dark : linesColor.light}" style="${linesStroke}"`;
  const lines = linesD ? `<path ${linesPaint} d="${linesD}" vector-effect="non-scaling-stroke" shape-rendering="geometricPrecision"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${role}${options.crisp === false ? '' : ' shape-rendering="crispEdges"'}>` +
    title +
    desc +
    style +
    tickText +
    (top ? `<g${shift}>${body}${lines}${line}</g>` : body + lines + line) +
    `</svg>`
  );
}
