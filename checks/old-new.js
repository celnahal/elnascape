// Old against new: the live canvases and the thumbnails drawn by two copies of the package, this
// folder's src and an earlier one (main's, copied into checks/out/), compared pixel by pixel. Made for
// 0.10.0 (2026-12-11), which draws small cells pixel by pixel (src/pixels.ts): where cells are wide,
// nothing may change.
//
// Two scapes, the old and the new, side by side at the same width, are given the same series and the
// same calls, on a clock of the check's own (as checks/at-once.js runs its frames), and their canvases
// (the triangle, its overlay, the timeline's strip) are compared at every frame: at rest; filling in;
// through a glide of the camera; a depth cut gliding in and out; a new palette, the lines and the other
// shape crossfading in; a new series fading in; the ring around the stretch pointed at. Then
// each series' thumbnail, drawn by both. Every comparison says how wide its cells were, in CSS
// pixels, and whether that is under the switch to pixels (PIXEL_CELLS, in CSS pixels), where pictures
// differ by design.
//
// The canvases are drawn in software from the first frame (willReadFrequently), as at-once.js's are.
// Run it in the demo:
//
//   1. npm run dev
//   2. mkdir -p checks/out/old && git show main:src ... (or cp -r src checks/out/old/src before changing it)
//   3. in a page of the demo's (its console):
//        await (await import('/checks/old-new.js')).check()
//
// Options: old (the earlier copy's folder), measures (of samples/nclimdiv.json: 'temperature',
// 'precipitation'), widths (CSS px), dprs, shapes, looks ('default', 'styled': the demo's host's own),
// animated (how many of each measure's areas go through every animation), rest (every other area
// compared at rest, default true), thumbs (canvas sizes, CSS px; [] for none). A row's `by` holds, for
// each animation that differed, the most pixels different in a frame and the most levels.

const BASE = import.meta.url.replace(/checks\/old-new\.js.*$/, '');
const realNow = performance.now.bind(performance);

/** The page's frames and clock, taken over: `step()` moves the clock a frame on and runs the frame. */
function takeOver() {
  let now = realNow();
  let id = 0;
  const queue = [];
  const raf = window.requestAnimationFrame;
  const caf = window.cancelAnimationFrame;
  window.requestAnimationFrame = (f) => (queue.push([--id, f]), id);
  window.cancelAnimationFrame = (i) => {
    const k = queue.findIndex(([j]) => j === i);
    if (k >= 0) queue.splice(k, 1);
    else if (i > 0) caf(i);
  };
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
  return {
    step(ms = 1000 / 60) {
      now += ms;
      for (const [, f] of queue.splice(0)) f(now);
    },
    restore() {
      window.requestAnimationFrame = raf;
      window.cancelAnimationFrame = caf;
      delete performance.now;
      for (const [, f] of queue.splice(0)) raf(f);
    },
  };
}

/** While f runs: canvases in software from the first (willReadFrequently), and an IntersectionObserver that sees everything at once (so that a hidden page fills in). */
function made(f) {
  const getContext = HTMLCanvasElement.prototype.getContext;
  const IO = window.IntersectionObserver;
  HTMLCanvasElement.prototype.getContext = function (type, o) {
    return getContext.call(this, type, type === '2d' ? { ...o, willReadFrequently: true } : o);
  };
  window.IntersectionObserver = class {
    constructor(cb) {
      this.cb = cb;
    }
    observe(el) {
      queueMicrotask(() => this.cb([{ target: el, isIntersecting: true, intersectionRatio: 1 }], this));
    }
    unobserve() {}
    disconnect() {}
  };
  try {
    return f();
  } finally {
    HTMLCanvasElement.prototype.getContext = getContext;
    window.IntersectionObserver = IO;
  }
}

/** Pretend the device has `dpr` pixels per CSS pixel, until undone. */
function pretendDpr(dpr) {
  const own = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => dpr });
  return () => (own ? Object.defineProperty(window, 'devicePixelRatio', own) : delete window.devicePixelRatio);
}

const pixelsOf = (c) => (c.width && c.height ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : new Uint8ClampedArray());
/** A scape's canvases as pixels: the triangle, its overlay, the timeline's strip. */
const snap = (scape) => [...scape.stage.querySelectorAll('canvas'), ...scape.timeline.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, px: pixelsOf(c) }));
/**
 * Pixels that differ between two pictures (a change of size counts every pixel), and how far apart:
 * the largest difference of a channel as it shows over the page (each colour channel weighted by the
 * pixel's alpha, in levels of 255; a nearly clear pixel's colour, which barely shows, counts little).
 */
function differ(x, y) {
  if (x.w !== y.w || x.h !== y.h) return { n: Math.max(x.w * x.h, y.w * y.h), most: 255 };
  let n = 0;
  let most = 0;
  // whole pixels first, as one number each; the channels only where they differ
  const xw = new Uint32Array(x.px.buffer, x.px.byteOffset, x.px.length >> 2);
  const yw = new Uint32Array(y.px.buffer, y.px.byteOffset, y.px.length >> 2);
  for (let i = 0; i < xw.length; i++) {
    if (xw[i] === yw[i]) continue;
    const p = i << 2;
    const ax = x.px[p + 3];
    const ay = y.px[p + 3];
    let d = Math.abs(ax - ay);
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(x.px[p + c] * ax - y.px[p + c] * ay) / 255);
    n++;
    if (d > most) most = d;
  }
  return { n, most: Math.round(most) };
}

const yieldTask = () =>
  new Promise((r) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => r();
    ch.port2.postMessage(0);
  });

/** The demo's host's own settings, as demo.css's `.styled` writes them (light), on a box. */
const STYLED_CSS = '--elnascape-ink:#2b2418;--elnascape-ink-3:#7a6f5c;--elnascape-surface:#fbf7ee;--elnascape-axis:#cfc5b0;--elnascape-funnel:rgb(190 129 10 / 0.1)';

/**
 * The old and the new scape, side by side, given the same calls: `frames(n)` steps both n frames and
 * compares their canvases at each (after the first, every `every`th), keeping the worst.
 */
async function pairOf(pkgs, series, o) {
  const boxes = pkgs.map(() => {
    const box = document.createElement('div');
    box.style.cssText = `width:${o.width}px;display:inline-block;vertical-align:top;margin:20px;font:12px sans-serif;${o.look === 'styled' ? STYLED_CSS : ''}`;
    document.body.append(box);
    return box;
  });
  const look = { ...(o.look === 'styled' ? { palette: 'black-white-gold', scale: 'eleven' } : pkgs[0].DEFAULT_LOOK), shape: o.shape };
  const scapes = made(() => pkgs.map((pkg, i) => pkg.createScape(boxes[i], series, { look, fillIn: o.fillIn, reducedMotion: false, aspect: 0.8 })));
  await yieldTask(); // (the fill starts on a microtask: the observer above)
  const result = { frames: 0, most: 0, worst: 0, at: null, by: {} };
  const compare = (what) => {
    const [a, b] = scapes.map(snap);
    const scenario = what.replace(/, frame \d+$/, '');
    a.forEach((c, i) => {
      const d = differ(c, b[i]);
      result.frames++;
      if (d.n) {
        const k = (result.by[scenario] ??= { pixels: 0, levels: 0 });
        k.pixels = Math.max(k.pixels, d.n);
        k.levels = Math.max(k.levels, d.most);
      }
      if (d.n > result.most) {
        result.most = d.n;
        result.at = `${what} (${['triangle', 'overlay', 'strip'][i]})`;
      }
      result.worst = Math.max(result.worst, d.most);
    });
  };
  return {
    scapes,
    result,
    compare,
    frames(clock, n, what, every = 1) {
      for (let f = 0; f < n; f++) {
        clock.step();
        if (f % every === 0 || f === n - 1) compare(`${what}, frame ${f}`);
      }
    },
    /** Each scape points at the middle of its own triangle, compared one at a time (the other lets go of a pointer on another scape). */
    pointer(clock) {
      const overlays = scapes.map((s) => {
        const r = s.triangle.getBoundingClientRect();
        s.triangle.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.6, pointerType: 'mouse', isPrimary: true, bubbles: true }));
        clock.step();
        return snap(s)[1];
      });
      const d = differ(overlays[0], overlays[1]);
      result.frames++;
      if (d.n > result.most) {
        result.most = d.n;
        result.at = 'pointer (overlay)';
      }
      result.worst = Math.max(result.worst, d.most);
      return scapes.map((s) => s.pointed);
    },
    destroy() {
      scapes.forEach((s) => s.destroy());
      boxes.forEach((b) => b.remove());
    },
  };
}

async function load(file) {
  const res = await fetch(`${BASE}${file}`);
  return res.ok ? res.json() : null;
}

export async function check(opts = {}) {
  const o = {
    old: 'checks/out/old/src',
    measures: ['temperature', 'precipitation'],
    widths: [962, 620, 320],
    dprs: [1, 2],
    shapes: ['diamonds', 'bricks'],
    looks: ['default', 'styled'],
    animated: 2,
    rest: true,
    thumbs: [[184, 147], [120, 96]],
    ...opts,
  };
  const pkgs = await Promise.all([import(/* @vite-ignore */ `${BASE}${o.old}/index.ts`), import(/* @vite-ignore */ `${BASE}src/index.ts`)]);
  const thumbs = await Promise.all([import(/* @vite-ignore */ `${BASE}${o.old}/thumbnails.ts`), import(/* @vite-ignore */ `${BASE}src/thumbnails.ts`)]);
  const { areaSeries } = await import(/* @vite-ignore */ `${BASE}demo/samples.ts`);
  const data = await load('samples/nclimdiv.json');
  // under the switch to pixels (in CSS pixels, by shape), where pictures differ by design
  const P = pkgs[1].PIXEL_CELLS ?? 0;
  const under = (cell, shape) => cell < (typeof P === 'number' ? P : P[shape]);
  if (!document.querySelector('link[data-old-new]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${BASE}src/style.css` });
    link.dataset.oldNew = '';
    document.head.append(link);
    await new Promise((r) => ((link.onload = r), (link.onerror = r)));
  }
  const rows = [];
  const clock = takeOver();
  try {
    for (const measure of o.measures) {
      const all = data.areas.map((_, i) => areaSeries(data, i, measure, () => 'own'));
      for (const dpr of o.dprs) {
        const undo = pretendDpr(dpr);
        try {
          for (const width of o.widths) {
            for (const shape of o.shapes) {
              for (const look of o.looks) {
                // every area at rest; the first `animated` of them through every animation
                for (let i = 0; i < (o.rest ? all.length : Math.min(o.animated, all.length)); i++) {
                  const s = all[i];
                  const n = s.last - s.first + 1;
                  const cell = width / n;
                  const animated = i < o.animated;
                  const pair = await pairOf(pkgs, s, { width, shape, look, fillIn: animated });
                  try {
                    if (animated) pair.frames(clock, 90, 'fill', 6);
                    else pair.frames(clock, 2, 'at rest');
                    if (animated) {
                      const [a, b] = [s.first + Math.round(n * 0.3), s.last - Math.round(n * 0.1)];
                      pair.scapes.forEach((x) => x.show(a, b));
                      pair.frames(clock, 50, 'glide', 3);
                      pair.scapes.forEach((x) => x.showAll());
                      pair.frames(clock, 50, 'glide out', 3);
                      pair.scapes.forEach((x) => x.setDepth(Math.max(2, Math.round(n / 4))));
                      pair.frames(clock, 50, 'depth', 3);
                      pair.scapes.forEach((x) => x.setDepth(null));
                      pair.frames(clock, 50, 'depth out', 5);
                      const lookNow = pair.scapes[0].look;
                      pair.scapes.forEach((x) => x.setLook({ ...lookNow, palette: lookNow.palette === 'black-white-gold' ? 'red-white-blue' : 'black-white-gold' }));
                      pair.frames(clock, 30, 'recolor', 3);
                      pair.scapes.forEach((x) => x.setLook({ ...lookNow, lines: [0.25, 0.5, 0.75] }));
                      pair.frames(clock, 30, 'lines', 3);
                      pair.scapes.forEach((x) => x.setLook({ ...lookNow, shape: shape === 'diamonds' ? 'bricks' : 'diamonds' }));
                      pair.frames(clock, 30, 'shape', 3);
                      pair.scapes.forEach((x) => x.setLook(lookNow));
                      pair.frames(clock, 30, 'shape back', 10);
                      const next = all[(i + 1) % all.length];
                      pair.scapes.forEach((x) => x.setSeries(next));
                      pair.frames(clock, 34, 'series', 3);
                      pair.scapes.forEach((x) => x.setSeries(s));
                      pair.frames(clock, 34, 'series back', 10);
                      pair.pointer(clock);
                    }
                  } finally {
                    pair.destroy();
                  }
                  rows.push({ measure, series: s.name, n, dpr, width, shape, look, cell: Math.round(cell * 100) / 100, pixels: under(cell, shape), animated, ...pair.result });
                }
              }
            }
          }
          // the thumbnails: every area, each size, both shapes, with lines and without, by both
          for (const [w, h] of o.thumbs) {
            for (const shape of o.shapes) {
              for (const lines of [false, [0.25, 0.5, 0.75]]) {
                for (const s of all) {
                  const n = s.last - s.first + 1;
                  const pics = thumbs.map((t) => {
                    const c = document.createElement('canvas');
                    c.style.cssText = `width:${w}px;height:${h}px;display:block`;
                    document.body.append(c);
                    c.getContext('2d', { willReadFrequently: true });
                    t.drawScape(c, s, { look: { ...pkgs[0].DEFAULT_LOOK, shape, lines }, theme: 'light' });
                    const p = { w: c.width, h: c.height, px: pixelsOf(c) };
                    c.remove();
                    return p;
                  });
                  const d = differ(pics[0], pics[1]);
                  // (a cell's width in CSS pixels, as drawScape works it out)
                  const cell = Math.min(Math.round(w * dpr) - 2 * Math.max(1, Math.round(dpr)), (Math.round(h * dpr) - Math.max(1, Math.round(dpr))) / 0.8) / n / dpr;
                  rows.push({ measure, series: s.name, n, dpr, width: w, shape, look: lines ? 'thumb, lines' : 'thumb', cell: Math.round(cell * 100) / 100, pixels: under(cell, shape), frames: 1, most: d.n, worst: d.most });
                }
              }
            }
          }
        } finally {
          undo();
        }
      }
    }
  } finally {
    clock.restore();
  }
  return rows;
}

/** check()'s rows summed: wide cells (all should be 0) and cells under the switch, each by measure. */
export function summary(rows) {
  const out = {};
  for (const r of rows) {
    const key = `${r.measure} ${r.look.startsWith('thumb') ? 'thumbnails' : 'scapes'} ${r.pixels ? 'pixels' : 'shapes'}`;
    const s = (out[key] ??= { comparisons: 0, frames: 0, different: 0, mostPixels: 0, cells: [Infinity, 0] });
    s.comparisons++;
    s.frames += r.frames;
    if (r.most) s.different++;
    s.mostPixels = Math.max(s.mostPixels, r.most);
    s.cells = [Math.min(s.cells[0], r.cell), Math.max(s.cells[1], r.cell)];
  }
  return out;
}
