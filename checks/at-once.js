// setSeries at once (`animate: false`), measured as the sports site measured its fade: a series renamed
// (the same places and periods, a new name) given to the scape, and its canvases read on every frame for
// 700 ms against the frame before the call. Then the controls: the same rename with the fade (the
// default), and with motion reduced; then at once over a fade under way, and to other periods.
//
// It makes a scape of its own, of invented series, and runs its frames itself: 60 a second on a clock of
// its own (requestAnimationFrame and performance.now are taken over while it runs, from before the
// scape is made), so a hidden or throttled browser measures the same. Run it in the demo:
//
//   1. npm run dev
//   2. in the demo's console: await (await import('/checks/at-once.js')).check()

// (as a string: Vite rewrites new URL(.., import.meta.url) as an asset)
const BASE = import.meta.url.replace(/checks\/at-once\.js.*$/, '');

/** The page's frames and clock, taken over: `step()` moves the clock a frame on and runs the frame. */
function takeOver() {
  let now = performance.now();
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

/** An invented series: smooth places with a little noise, two stretches with none, three marks. */
function invented(name, seed, first = 1901, last = 2025) {
  const n = last - first + 1;
  const noise = (i, k) => {
    const x = Math.sin((i + 1) * 12.9898 + (k + 1) * 78.233 + seed * 3.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    name,
    first,
    last,
    marks: [first + 10, { period: first + 40, strong: true }, last - 5],
    place: (i, k) => (i === 3 && k < 2 ? null : Math.min(1, Math.max(0, 0.5 + 0.42 * Math.sin(i / 9 + seed) * (1 - k / n) + 0.06 * noise(i, k)))),
  };
}

/** The scape's canvases (the triangle, its overlay, the timeline's strip) as pixels. */
function snap(scape) {
  return [...scape.stage.querySelectorAll('canvas'), ...scape.timeline.querySelectorAll('canvas')].map((c) => ({
    w: c.width,
    h: c.height,
    px: c.width && c.height ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : new Uint8ClampedArray(),
  }));
}
/** Pixels that differ between two snaps, over every canvas (a change of size counts every pixel). */
function differ(x, y) {
  let n = 0;
  x.forEach((c, i) => {
    const d = y[i];
    if (!d || c.w !== d.w || c.h !== d.h) return void (n += c.w * c.h);
    for (let p = 0; p < c.px.length; p += 4) if (c.px[p] !== d.px[p] || c.px[p + 1] !== d.px[p + 1] || c.px[p + 2] !== d.px[p + 2] || c.px[p + 3] !== d.px[p + 3]) n++;
  });
  return n;
}
/** The triangle's ink (the sum of its alpha) as a share of another snap's, and the timeline's. */
function ink(s, of) {
  const sum = (c) => c.px.reduce((t, v, i) => (i % 4 === 3 ? t + v : t), 0);
  return { triangle: sum(s[0]) / sum(of[0]), timeline: sum(s[s.length - 1]) / sum(of[of.length - 1]) };
}
const round = (x) => Math.round(x * 1000) / 1000;

/** Frames until nothing moves: not busy, and the canvases the same for 10 frames. */
function rest(scape, clock) {
  let last = snap(scape);
  for (let i = 0, still = 0; i < 600 && still < 10; i++) {
    clock.step();
    const now = snap(scape);
    still = !scape.busy && differ(last, now) === 0 ? still + 1 : 0;
    last = now;
  }
}

/** Give the scape `next` with these options, and watch 700 ms of frames against the frame before. */
function watch(scape, clock, next, how) {
  rest(scape, clock);
  const { a, b } = scape.selection;
  const before = snap(scape);
  const settles = [];
  const off = scape.on('settle', (e) => settles.push(e));
  scape.setSeries(next, { a, b, ...how });
  const busy = scape.busy;
  const label = scape.triangle.getAttribute('aria-label');
  let most = 0;
  let least = { triangle: 1, timeline: 1 };
  for (let f = 0; f < 42; f++) {
    clock.step();
    const now = snap(scape);
    most = Math.max(most, differ(before, now));
    const i = ink(now, before);
    least = { triangle: Math.min(least.triangle, i.triangle), timeline: Math.min(least.timeline, i.timeline) };
  }
  rest(scape, clock);
  off();
  return {
    how: JSON.stringify(how),
    busyAfterCall: busy,
    label,
    settles,
    mostPixelsDifferent: most,
    leastInk: { triangle: round(least.triangle), timeline: round(least.timeline) },
    pixelsDifferentAtRest: differ(before, snap(scape)),
  };
}

export async function check() {
  const pkg = await import(`${BASE}src/index.ts`);
  if (!document.querySelector('link[href$="src/style.css"]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${BASE}src/style.css` });
    document.head.append(link);
    await new Promise((r) => ((link.onload = r), (link.onerror = r)));
  }
  const box = document.createElement('div');
  box.style.cssText = 'width:900px;margin:40px auto';
  document.body.append(box);
  const clock = takeOver();
  const one = invented('Harbour Ironworks', 1);
  const renamed = { ...one, name: 'Lighthouse Assemblers' };
  const other = invented('Upland Millers', 2);
  const out = [];
  let scape;
  try {
    // Its canvases drawn in software from the first frame (willReadFrequently). Chrome moves a canvas
    // that is read often off the GPU by itself, part way through, and the two draw edges and text
    // differently: 2026-12-10, about 160,000 pixels of the triangle, with nothing else changed.
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, o) {
      return getContext.call(this, type, type === '2d' ? { ...o, willReadFrequently: true } : o);
    };
    try {
      scape = pkg.createScape(box, one, { fillIn: false, reducedMotion: false });
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
    }
    // (the scape's watch on its box answers between tasks: let it, then run its frames)
    await new Promise((r) => setTimeout(r, 50));
    rest(scape, clock);
    const atRest = snap(scape);

    out.push(watch(scape, clock, renamed, { animate: false }));
    out.push(watch(scape, clock, one, {}));
    scape.setOptions({ reducedMotion: true });
    out.push(watch(scape, clock, renamed, {}));
    scape.setOptions({ reducedMotion: false });
    out.push(watch(scape, clock, one, { animate: false }));

    // at once over a fade under way: the fade ends there, on the picture the series has at rest
    rest(scape, clock);
    scape.setSeries(other);
    for (let f = 0; f < 7; f++) clock.step(); // (about 120 ms into the fade)
    const fading = scape.busy;
    scape.setSeries(renamed, { animate: false });
    const busy = scape.busy;
    let most = 0;
    for (let f = 0; f < 42; f++) {
      clock.step();
      most = Math.max(most, differ(atRest, snap(scape)));
    }
    out.push({ how: 'at once over a fade under way', fadingBefore: fading, busyAfterCall: busy, mostPixelsDifferentFromRest: most });

    // at once, to other periods: shown at once, and settled there; then the same series, at once
    rest(scape, clock);
    const settles = [];
    const off = scape.on('settle', (e) => settles.push(e));
    scape.setSeries(one, { a: 1932, b: 1994, animate: false });
    const s1 = { selection: { ...scape.selection }, busy: scape.busy };
    scape.setSeries(one, { a: 1950, b: 1960, animate: false });
    const s2 = { selection: { ...scape.selection }, busy: scape.busy };
    off();
    out.push({ how: 'at once, other periods (1932-1994), then the same series (1950-1960)', afterFirst: s1, afterSecond: s2, settles });

    // a mouse resting on the triangle: at once, it points into the renamed series at the same stretch
    scape.setSeries(one, { animate: false });
    rest(scape, clock);
    const r = scape.triangle.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    scape.triangle.dispatchEvent(new PointerEvent('pointermove', { ...at, pointerType: 'mouse', isPrimary: true, bubbles: true }));
    clock.step();
    const pointedBefore = scape.pointed;
    const heard = [];
    const offs = ['tip', 'tiphide', 'point'].map((t) => scape.on(t, (e) => heard.push(t === 'tip' ? `tip ${e.cell.a}-${e.cell.b}` : t === 'point' ? `point ${e.cell ? `${e.cell.a}-${e.cell.b}` : 'none'}` : t)));
    scape.setSeries(renamed, { animate: false });
    clock.step();
    offs.forEach((f) => f());
    out.push({ how: 'at once, a mouse resting on the triangle', pointedBefore, pointedAfter: scape.pointed, heard });
  } finally {
    scape?.destroy();
    box.remove();
    clock.restore();
  }
  return out;
}
