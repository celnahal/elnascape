// Small scapes in canvases: a grid of every series, say. Each is drawn only when what it shows is out of
// date and it is near the screen (within a window's height of it), never inside a shut <details>, a
// few a frame, those in the window first, so that a change of look or places never holds a page up.
// A canvas keeps the size its CSS gives it; the picture fits inside, centred along the top.

import { ASPECT, DEFAULT_LOOK, EDGE, NONE, hexagonCorners, outlineOf, categoryCss, cellIndex, cssFor, isCategorical, lengthOf, lookCss, sameLook, stepsFor, type AnySeries, type Look, type Theme } from './core.ts';
import { forcedColors, resolveColor, rgbaOf } from './dom.ts';
import { lineClasses, lineSegments } from './lines.ts';
import { byPixels, drawPixels, packColors, packRgba, type PixelCells } from './pixels.ts';

export type DrawOptions = {
  look?: Look;
  theme?: Theme;
  /** The line around the triangle, as CSS. Default --elnascape-edge, else --elnascape-axis, where the canvas is; else EDGE for the theme. In forced colours, the system's text colour (CanvasText). */
  edge?: string;
  /** The triangle's height over its width. Default ASPECT. */
  aspect?: number;
  /** The look's colours as CSS for the series' kind (cssFor), when the caller has them already. */
  colors?: string[];
  /** The cells' bytes (stepsFor), when the caller has them already. */
  steps?: Uint8Array;
  /** The cells' classes for the look's lines (lineClasses; null for none), when the caller has them already. */
  classes?: Uint8Array | null;
  /** The lines' colour, as CSS. Default --elnascape-lines, else the surface, where the canvas is. In forced colours, the system's background (Canvas). */
  lines?: string;
  /** The lines' width in CSS pixels. Default --elnascape-lines-width where the canvas is, else 1. */
  linesWidth?: number;
  /** Cells narrower than this many CSS pixels are drawn pixel by pixel (as the scape's `pixelCells`). Default PIXEL_CELLS. */
  pixelCells?: PixelCells;
};

/** Colours packed for pixels (pixels.ts), by the list of them. */
const packed = new WeakMap<readonly string[], Uint32Array>();
const packedOf = (css: readonly string[]): Uint32Array => {
  let p = packed.get(css);
  if (!p) packed.set(css, (p = packColors(css.map(rgbaOf))));
  return p;
};

/**
 * A series' scape drawn into a canvas, at the canvas's CSS size and the device's pixels, the line
 * around it a line's width in from the top and the sides.
 */
export function drawScape(canvas: HTMLCanvasElement, s: AnySeries, o: DrawOptions = {}): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const look = o.look ?? DEFAULT_LOOK;
  const theme = o.theme ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const css = o.colors ?? cssFor(s, look, theme);
  const table = o.steps ?? stepsFor(s, look);
  // (in forced colours, the system's text colour, as the scape's own line: style.css)
  const edgeCss = forcedColors().matches ? 'CanvasText' : `var(--elnascape-edge, var(--elnascape-axis, ${EDGE[theme]}))`;
  const edgeColor = o.edge ?? resolveColor(canvas, edgeCss, EDGE[theme]);
  const aspect = o.aspect ?? ASPECT;
  const l = lengthOf(s);
  const step = (i: number, k: number) => {
    const v = table[cellIndex(l, i, k)];
    return v === NONE ? css.length - 1 : v;
  };
  // in the canvas's own pixels; the triangle kept a line's width in from the top and the sides
  const lw = Math.max(1, Math.round(dpr));
  const tw = Math.min(canvas.width - 2 * lw, (canvas.height - lw) / aspect);
  const cw = tw / l;
  const ch = cw * aspect;
  const x0 = (canvas.width - tw) / 2;
  const y0 = lw;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const half = lw % 2 ? 0.5 : 0;
  const edge = (key: number) => Math.round(x0 + (key / 2) * cw); // in half-bricks
  const row = (k: number) => Math.round(y0 + k * ch);
  const cls = o.classes !== undefined ? o.classes : lineClasses(s, look, isCategorical(s) ? table : undefined);
  const linesWidth = cls ? (o.linesWidth ?? linesWidthAt(canvas)) : 0;
  const linesColor = () => {
    const fallback = theme === 'dark' ? '#000000' : '#ffffff';
    return o.lines ?? resolveColor(canvas, forcedColors().matches ? 'Canvas' : 'var(--elnascape-lines, var(--elnascape-surface, Canvas))', fallback);
  };
  // small cells, pixel by pixel (pixels.ts), their lines too
  const pixels = byPixels(cw / dpr, look.shape, o.pixelCells);
  if (pixels) {
    const image = ctx.createImageData(canvas.width, canvas.height);
    const lines = cls && linesWidth > 0 ? { classes: cls, color: packRgba(...rgbaOf(linesColor())), width: linesWidth * dpr } : null;
    drawPixels(
      new Uint32Array(image.data.buffer),
      { x: 0, y: 0, width: canvas.width, height: canvas.height },
      { shape: look.shape, dpr: 1, x0, top: y0, cw, ch, va: 0, vb: l },
      { first: 0, length: l, table, colors: packedOf(css), rows: new Float32Array(l).fill(1) },
      lines,
    );
    ctx.putImageData(image, 0, 0);
  }
  ctx.beginPath();
  if (look.shape === 'diamonds') {
    if (!pixels) {
      // the grid of first and last period, turned; the top row's upper halves cut off
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, canvas.width, canvas.height);
      ctx.clip();
      ctx.setTransform(cw / 2, -ch, cw / 2, ch, x0, y0);
      const batches = new Map<number, Path2D>();
      for (let k = 0; k < l; k++) {
        for (let i = 0; i + k < l; i++) {
          const c = step(i, k);
          let p = batches.get(c);
          if (!p) batches.set(c, (p = new Path2D()));
          p.rect(i, i + k, 1, 1);
        }
      }
      for (const [c, p] of batches) {
        ctx.fillStyle = css[c];
        ctx.fill(p);
      }
      ctx.restore();
      ctx.beginPath();
    }
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + tw, y0);
    ctx.lineTo(x0 + tw / 2, y0 + l * ch);
    ctx.closePath();
  } else if (look.shape === 'hexagons') {
    const hx = (key: number) => x0 + (key / 2) * cw;
    const hy = (row: number) => y0 + row * ch;
    if (!pixels) {
      // each hexagon, those of a colour as one path; the top row's tops cut off
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, canvas.width, canvas.height);
      ctx.clip();
      const batches = new Map<number, Path2D>();
      for (let k = 0; k < l; k++) {
        for (let i = 0; i + k < l; i++) {
          const c = step(i, k);
          let p = batches.get(c);
          if (!p) batches.set(c, (p = new Path2D()));
          const pts = hexagonCorners(i, k);
          p.moveTo(hx(pts[0][0]), hy(pts[0][1]));
          for (let j = 1; j < 6; j++) p.lineTo(hx(pts[j][0]), hy(pts[j][1]));
          p.closePath();
        }
      }
      for (const [c, p] of batches) {
        ctx.fillStyle = css[c];
        ctx.fill(p);
      }
      ctx.restore();
    }
    // the sawtooth
    ctx.beginPath();
    outlineOf('hexagons', 0, l).forEach(([key, row], j) => (j ? ctx.lineTo(hx(key), hy(row)) : ctx.moveTo(hx(key), hy(row))));
    ctx.closePath();
  } else {
    if (!pixels) {
      for (let k = 0; k < l; k++) {
        for (let i = 0; i + k < l; i++) {
          const key = 2 * i + k;
          ctx.fillStyle = css[step(i, k)];
          ctx.fillRect(edge(key), row(k), edge(key + 2) - edge(key), row(k + 1) - row(k));
        }
      }
    }
    // the steps
    ctx.beginPath();
    ctx.moveTo(edge(0) + half, row(0) + half);
    ctx.lineTo(edge(2 * l) + half, row(0) + half);
    for (let k = 0; k < l; k++) {
      ctx.lineTo(edge(2 * l - k) + half, row(k + 1) + half);
      if (k + 1 < l) ctx.lineTo(edge(2 * l - k - 1) + half, row(k + 1) + half);
    }
    ctx.lineTo(edge(l - 1) + half, row(l) + half);
    for (let k = l - 1; k > 0; k--) {
      ctx.lineTo(edge(k) + half, row(k) + half);
      ctx.lineTo(edge(k - 1) + half, row(k) + half);
    }
    ctx.closePath();
  }
  // the lines between stretches that differ, under the line around it (a path of their own: the line
  // around it is the current path)
  ctx.save();
  if (cls && !pixels && linesWidth > 0) {
    const width = linesWidth;
    const bricks = look.shape === 'bricks';
    const px = bricks ? Math.max(1, Math.round(width * dpr)) : width * dpr;
    const off = bricks && px % 2 ? 0.5 : 0;
    const x = bricks ? (key: number) => edge(key) + off : (key: number) => x0 + (key / 2) * cw;
    const y = bricks ? (k: number) => row(k) + off : (k: number) => y0 + k * ch;
    const classAt = (i: number, k: number) => (i < 0 || k < 0 || i + k >= l ? -1 : cls[cellIndex(l, i, k)]);
    const lines = new Path2D();
    for (const r of lineSegments(look.shape, 0, l, l, classAt)) {
      for (const [p, q] of r) {
        lines.moveTo(x(p[0]), y(p[1]));
        lines.lineTo(x(q[0]), y(q[1]));
      }
    }
    ctx.strokeStyle = linesColor();
    ctx.lineWidth = px;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(lines);
  }
  ctx.restore();
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** The lines' width where a canvas is (--elnascape-lines-width), in CSS pixels: 1 unless set. */
function linesWidthAt(canvas: HTMLCanvasElement): number {
  const v = parseFloat(getComputedStyle(canvas).getPropertyValue('--elnascape-lines-width'));
  return Number.isFinite(v) ? Math.max(0, v) : 1;
}

export type ThumbnailOptions = {
  look?: Look;
  /** The triangle's height over its width. Default ASPECT. */
  aspect?: number;
  /** 'auto' (the default) follows the reader's system. */
  theme?: 'auto' | Theme;
  /** Cells narrower than this many CSS pixels are drawn pixel by pixel (as drawScape's `pixelCells`). Default PIXEL_CELLS. */
  pixelCells?: PixelCells;
};

export interface Thumbnails {
  /** Draw `series` in `canvas`, now or when it comes near the screen. Adding a canvas again changes its series. */
  add(canvas: HTMLCanvasElement, series: AnySeries): void;
  remove(canvas: HTMLCanvasElement): void;
  setLook(look: Look): void;
  setTheme(theme: 'auto' | Theme): void;
  /** The series' places changed (all of them, or these): they are drawn again. */
  placesChanged(series?: Iterable<AnySeries>): void;
  /** While paused (the page hidden under something, say), nothing is drawn; unpaused, what is due is. */
  paused: boolean;
  /** Draw what is due now (after a <details> opens, say). */
  refresh(): void;
  destroy(): void;
}

const BUDGET = 8; // ms of drawing a frame, past the first picture

export function createThumbnails(init: ThumbnailOptions = {}): Thumbnails {
  let look = init.look ?? DEFAULT_LOOK;
  let themeOpt = init.theme ?? 'auto';
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const theme = (): Theme => (themeOpt !== 'auto' ? themeOpt : darkQuery.matches ? 'dark' : 'light');
  /** The look's colours for each kind of series, on the page's theme. */
  const palettes = () => ({ place: lookCss(look, theme()), category: categoryCss(look, theme()) });
  let colors = palettes();
  let version = 0;
  let paused = false;
  const seriesOf = new Map<HTMLCanvasElement, AnySeries>();
  const drawn = new WeakMap<HTMLCanvasElement, string>();
  let tables = new WeakMap<AnySeries, Uint8Array>();
  let classes = new WeakMap<AnySeries, Uint8Array | null>();
  const near = new Set<HTMLCanvasElement>();
  let frame = 0;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 3);
  const keyOf = (c: HTMLCanvasElement) => `${version}:${c.clientWidth}x${c.clientHeight}@${dpr()}`;
  const due = (c: HTMLCanvasElement) => !c.closest('details:not([open])') && drawn.get(c) !== keyOf(c);

  function stepsOf(s: AnySeries): Uint8Array {
    let t = tables.get(s);
    if (!t) tables.set(s, (t = stepsFor(s, look)));
    return t;
  }
  function classesOf(s: AnySeries): Uint8Array | null {
    let t = classes.get(s);
    if (t === undefined) classes.set(s, (t = lineClasses(s, look, isCategorical(s) ? stepsOf(s) : undefined)));
    return t;
  }
  function refresh(): void {
    if (!frame && !paused && near.size) frame = requestAnimationFrame(drawDue);
  }
  function stale(): void {
    version++;
    refresh();
  }
  function drawDue(): void {
    frame = 0;
    const list = [...near].filter(due);
    if (!list.length) return;
    const vh = window.innerHeight;
    const away = (c: HTMLCanvasElement) => {
      const r = c.getBoundingClientRect();
      return r.bottom < 0 ? -r.bottom : r.top > vh ? r.top - vh : 0;
    };
    list.sort((x, y) => away(x) - away(y));
    const until = performance.now() + BUDGET;
    let n = 0;
    for (const c of list) {
      const s = seriesOf.get(c);
      if (!s) continue;
      // the key of the size it is drawn at, read before drawing
      const key = keyOf(c);
      drawScape(c, s, { look, theme: theme(), colors: isCategorical(s) ? colors.category : colors.place, steps: stepsOf(s), classes: classesOf(s), aspect: init.aspect, pixelCells: init.pixelCells });
      drawn.set(c, key);
      n++;
      if (performance.now() > until) break;
    }
    if (n < list.length) frame = requestAnimationFrame(drawDue);
  }
  const watch = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        const c = en.target as HTMLCanvasElement;
        if (en.isIntersecting) near.add(c);
        else near.delete(c);
      }
      refresh();
    },
    { rootMargin: '100% 0px' },
  );
  // a picture whose size changes is out of date by its key
  const sizes = new ResizeObserver(() => refresh());
  const onTheme = () => {
    if (themeOpt !== 'auto') return;
    colors = palettes();
    stale();
  };
  darkQuery.addEventListener('change', onTheme);
  // forced colours on or off: the line around each picture changes
  const forcedQuery = forcedColors();
  const onForced = () => stale();
  forcedQuery.addEventListener('change', onForced);
  // a <details> opening shows pictures that were not drawn while it was shut
  const onToggle = (e: Event) => {
    if ((e.target as HTMLDetailsElement).open) refresh();
  };
  document.addEventListener('toggle', onToggle, true);

  return {
    add(canvas, series) {
      const had = seriesOf.get(canvas);
      seriesOf.set(canvas, series);
      if (had) {
        if (had !== series) drawn.delete(canvas);
        refresh();
        return;
      }
      watch.observe(canvas);
      sizes.observe(canvas);
    },
    remove(canvas) {
      seriesOf.delete(canvas);
      near.delete(canvas);
      watch.unobserve(canvas);
      sizes.unobserve(canvas);
    },
    setLook(next) {
      if (sameLook(next, look)) return;
      // the cells' bytes hang on the scale (places) and the palette's count (categories); the classes on those and the lines
      if (next.scale !== look.scale || (next.categories ?? 'eight') !== (look.categories ?? 'eight')) tables = new WeakMap();
      classes = new WeakMap();
      look = next;
      colors = palettes();
      stale();
    },
    setTheme(next) {
      themeOpt = next;
      colors = palettes();
      stale();
    },
    placesChanged(list) {
      if (list) {
        for (const s of list) {
          tables.delete(s);
          classes.delete(s);
        }
      } else {
        tables = new WeakMap();
        classes = new WeakMap();
      }
      stale();
    },
    get paused() {
      return paused;
    },
    set paused(on: boolean) {
      paused = on;
      if (!on) refresh();
    },
    refresh,
    destroy() {
      if (frame) cancelAnimationFrame(frame);
      watch.disconnect();
      sizes.disconnect();
      darkQuery.removeEventListener('change', onTheme);
      forcedQuery.removeEventListener('change', onForced);
      document.removeEventListener('toggle', onToggle, true);
      seriesOf.clear();
      near.clear();
    },
  };
}
