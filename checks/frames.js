// How long the live scape and the thumbnails take to draw long series: a scape of its own, 620 CSS
// pixels wide, drawn at 40, 120, 300, 600 and 1,500 periods, for a picture and through a glide of the
// camera. Since 0.10.0, which draws small cells pixel by pixel (src/pixels.ts): run it against this
// folder's src and against an earlier copy of it (main's, say, copied into checks/out/), and compare.
//
// Its frames are run on a clock of its own (as checks/at-once.js does), so a hidden or throttled browser
// measures the same: each frame is timed on the real clock, the triangle read back after it (one pixel)
// so that what the frame drew is drawn by then. The canvases are drawn in software (willReadFrequently),
// as at-once.js does: the same from the first frame to the last. `real: true` instead runs the
// browser's own frames, in its own canvases, and counts them through a glide: that needs a browser on
// screen. Run it in the demo:
//
//   1. npm run dev
//   2. in the demo's console:
//        await (await import('/checks/frames.js')).check()
//        await (await import('/checks/frames.js')).check({ src: 'checks/out/old/src' })
//
// Options: src (a folder with index.ts and thumbnails.ts, from this folder's top), sizes, kinds
// ('smooth', 'fads', 'noise'), shapes, lines (true, false), dpr (the device's pixels per CSS pixel,
// pretended), width (CSS px), glide (frames timed in each glide), real, gpu (the browser's own canvases,
// each run of frames read back once), scape (false: the thumbnails alone), thumbs (the thumbnails too,
// their cells' bytes made beforehand).

// (as a string: Vite rewrites new URL(.., import.meta.url) as an asset)
const BASE = import.meta.url.replace(/checks\/frames\.js.*$/, '');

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

/** A seeded random number from 0 to 1 (mulberry32). */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (i, k, seed) => {
  const x = Math.sin((i + 1) * 12.9898 + (k + 1) * 78.233 + seed * 3.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Invented series of n periods: a smooth place series, kinds in fads (regions), or a category for each stretch at random. */
const KINDS = {
  smooth: (n, seed = 1) => ({
    name: `smooth ${n}`,
    first: 1,
    last: n,
    marks: [Math.ceil(n / 10), Math.ceil(n / 2)],
    place: (i, k) => (i === 3 && k < 2 ? null : Math.min(1, Math.max(0, 0.5 + 0.42 * Math.sin((i * 14) / n + seed) * (1 - k / n) + 0.06 * hash(i, k, seed)))),
  }),
  fads: (n, seed = 11, kinds = 8) => {
    const r = rng(seed);
    const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
    const pop = Array.from({ length: kinds }, () => {
      const bumps = Array.from({ length: 2 + Math.floor(r() * 3) }, () => ({ at: r() * n, wide: n / 30 + (r() * n) / 4, high: 0.5 + r() * 2 }));
      let noise = 0;
      return Array.from({ length: n }, (_, t) => {
        noise = 0.85 * noise + 0.25 * gauss();
        return Math.max(0.02, 0.3 + bumps.reduce((s, b) => s + b.high * Math.exp(-(((t - b.at) / b.wide) ** 2)), 0)) * Math.exp(noise);
      });
    });
    const totals = Array.from({ length: n }, (_, t) => pop.reduce((s, row) => s + row[t], 0));
    const cum = pop.map((row) => row.reduce((c, v, t) => (c.push(c[c.length - 1] + v / totals[t]), c), [0]));
    const leader = (i, k) => {
      let kind = 0;
      let best = -1;
      let next = -1;
      for (let e = 0; e < kinds; e++) {
        const v = (cum[e][i + k + 1] - cum[e][i]) / (k + 1);
        if (v > best) [next, best, kind] = [best, v, e];
        else if (v > next) next = v;
      }
      return { kind, lead: best - next, share: best };
    };
    return { name: `fads ${n}`, first: 1, last: n, category: (i, k) => leader(i, k).kind, strength: (i, k) => { const l = leader(i, k); return Math.min(1, l.lead / (l.share / 5)); } };
  },
  noise: (n, seed = 5) => ({
    name: `noise ${n}`,
    first: 1,
    last: n,
    category: (i, k) => (hash(i, k, seed) < 0.01 ? null : Math.floor(hash(i, k, seed + 1) * 9)),
    strength: (i, k) => hash(i, k, seed + 2),
  }),
};

/** An invented series of n periods: 'smooth', 'fads' or 'noise'. */
export const series = (kind, n) => KINDS[kind](n);

const stats = (ms) => {
  const s = [...ms].sort((x, y) => x - y);
  const r = (x) => Math.round(x * 10) / 10;
  return { frames: s.length, mean: r(s.reduce((t, v) => t + v, 0) / (s.length || 1)), median: r(s[Math.floor(s.length / 2)] ?? 0), worst: r(s[s.length - 1] ?? 0) };
};

/** Pretend the device has `dpr` pixels per CSS pixel (window.devicePixelRatio), until undone. */
function pretendDpr(dpr) {
  if (!dpr) return () => {};
  const own = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => dpr });
  return () => (own ? Object.defineProperty(window, 'devicePixelRatio', own) : delete window.devicePixelRatio);
}

/** Contexts made in software from the first (willReadFrequently), while f runs. */
function software(f) {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, o) {
    return getContext.call(this, type, type === '2d' ? { ...o, willReadFrequently: true } : o);
  };
  try {
    return f();
  } finally {
    HTMLCanvasElement.prototype.getContext = getContext;
  }
}

const flush = (canvas) => canvas.getContext('2d').getImageData(0, 0, 1, 1);
/** A turn of the page's tasks (not a timer: a hidden page's timers wait a second or more). */
const yieldTask = () => new Promise((r) => {
  const ch = new MessageChannel();
  ch.port1.onmessage = () => r();
  ch.port2.postMessage(0);
});

/** One scape: a picture (the whole series, drawn again), then a glide in and out, each frame timed. */
async function measureScape(pkg, series, look, o) {
  const box = document.createElement('div');
  box.style.cssText = `width:${o.width}px;margin:40px auto`;
  document.body.append(box);
  const clock = o.real ? null : takeOver();
  let scape;
  try {
    const make = () => pkg.createScape(box, series, { look, fillIn: false, reducedMotion: false });
    scape = o.real || o.gpu ? make() : software(make);
    await yieldTask();
    const n = series.last - series.first + 1;
    const cut = Math.max(1, Math.round(n * 0.06));
    if (o.real) {
      // the browser's frames through a glide in and one out: how many, and the longest between two
      const gaps = [];
      for (const [a, b] of [[series.first + cut, series.last - cut], [series.first, series.last]]) {
        await new Promise((r) => requestAnimationFrame(r));
        scape.show(a, b);
        let last = realNow();
        while (scape.busy) {
          await new Promise((r) => requestAnimationFrame(r));
          const t = realNow();
          gaps.push(t - last);
          last = t;
        }
      }
      return { glide: stats(gaps), perSecond: Math.round((gaps.length / gaps.reduce((t, v) => t + v, 0)) * 1000) };
    }
    const timed = () => {
      const t0 = realNow();
      clock.step();
      flush(scape.triangle);
      return realNow() - t0;
    };
    if (o.gpu) {
      // the browser's own canvases (on the GPU, where it has one): a run of frames timed together and
      // read back once at its end, so that a canvas read often is not moved off the GPU part way
      const batch = (n, f) => {
        const t0 = realNow();
        for (let i = 0; i < n; i++) f();
        flush(scape.triangle);
        return (realNow() - t0) / n;
      };
      for (let i = 0; i < 5; i++) clock.step();
      flush(scape.triangle);
      const picture = batch(5, () => {
        scape.refreshTheme();
        clock.step();
      });
      const glide = [];
      for (const [a, b] of [[series.first + cut, series.last - cut], [series.first, series.last]]) {
        scape.show(a, b);
        glide.push(batch(o.glide, () => clock.step()));
        while (scape.busy) clock.step();
      }
      return { picture, glide: stats(glide) };
    }
    for (let i = 0; i < 5; i++) clock.step();
    // a picture: the whole series drawn again (the theme read again: a frame that draws everything)
    const pictures = [];
    for (let i = 0; i < 5; i++) {
      scape.refreshTheme();
      pictures.push(timed());
    }
    // a glide in to the middle, nearly all of it (the cells stay small), and back out
    const glide = [];
    for (const [a, b] of [[series.first + cut, series.last - cut], [series.first, series.last]]) {
      scape.show(a, b);
      for (let i = 0; i < o.glide && scape.busy; i++) glide.push(timed());
      while (scape.busy) clock.step();
    }
    return { picture: stats(pictures).median, glide: stats(glide) };
  } finally {
    scape?.destroy();
    box.remove();
    clock?.restore();
  }
}

/** A thumbnail, 180 × 144 CSS pixels: drawn five times, the median. */
function measureThumb(thumbs, series, look, pkg, linesOf) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:180px;height:144px;display:block';
  document.body.append(canvas);
  try {
    canvas.getContext('2d', { willReadFrequently: true });
    // (the cells' bytes and colours as createThumbnails keeps them: the drawing alone is timed)
    const steps = pkg.stepsFor(series, look);
    const colors = pkg.cssFor(series, look, 'light');
    const classes = linesOf.lineClasses(series, look, 'category' in series ? steps : undefined);
    const times = [];
    for (let i = 0; i < 5; i++) {
      const t0 = realNow();
      thumbs.drawScape(canvas, series, { look, steps, colors, classes });
      flush(canvas);
      times.push(realNow() - t0);
    }
    return stats(times).median;
  } finally {
    canvas.remove();
  }
}

export async function check(opts = {}) {
  const o = {
    src: 'src',
    sizes: [40, 120, 300, 600, 1500],
    kinds: ['smooth', 'fads', 'noise'],
    shapes: ['diamonds', 'bricks', 'hexagons'],
    lines: [false],
    dpr: 1,
    width: 620,
    glide: 24,
    real: false,
    gpu: false,
    scape: true,
    thumbs: true,
    ...opts,
  };
  const pkg = await import(/* @vite-ignore */ `${BASE}${o.src}/index.ts`);
  const thumbs = await import(/* @vite-ignore */ `${BASE}${o.src}/thumbnails.ts`);
  const linesOf = await import(/* @vite-ignore */ `${BASE}${o.src}/lines.ts`);
  if (!document.querySelector('link[href$="/style.css"][data-frames]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${BASE}${o.src}/style.css` });
    link.dataset.frames = '';
    document.head.append(link);
    await new Promise((r) => ((link.onload = r), (link.onerror = r)));
  }
  const undo = pretendDpr(o.dpr);
  const out = [];
  try {
    for (const kind of o.kinds) {
      for (const n of o.sizes) {
        const series = KINDS[kind](n);
        for (const shape of o.shapes) {
          for (const lines of o.lines) {
            const look = { ...pkg.DEFAULT_LOOK, shape, lines };
            const row = { src: o.src, kind, n, shape, lines, dpr: window.devicePixelRatio, cell: Math.round(((o.width * window.devicePixelRatio) / n) * 100) / 100 };
            if (o.scape) Object.assign(row, await measureScape(pkg, series, look, o));
            if (o.thumbs && !o.real && !o.gpu) row.thumb = Math.round(measureThumb(thumbs, series, look, pkg, linesOf) * 10) / 10;
            out.push(row);
          }
        }
      }
    }
  } finally {
    undo();
  }
  return out;
}

/** The rows of check() as lines of text, for reading. */
export const table = (rows) =>
  rows
    .map((r) =>
      [r.kind.padEnd(6), String(r.n).padStart(5), r.shape.padEnd(8), r.lines ? 'lines' : '     ', `dpr ${r.dpr}`, `cell ${String(r.cell).padStart(5)}`, r.picture === undefined ? '' : `picture ${String(Math.round(r.picture * 10) / 10).padStart(6)}`, r.glide ? `glide ${String(r.glide.mean).padStart(6)} (worst ${r.glide.worst})` : '', r.perSecond ? `${r.perSecond}/s` : '', r.thumb === undefined ? '' : `thumb ${r.thumb}`].join('  '),
    )
    .join('\n');
