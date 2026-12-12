// Marks in a host's own shape, standing on the triangle's top edge, that come up near the period pointed at
// (the `marks` option). What is drawn is measured, not what the layout says (test/marks.test.ts has
// that): the marks here are plain blocks in a colour of their own, found again in the canvases' pixels.
//
// It makes scapes of its own, of 120 invented periods with five marks in a row among others, in a box
// fixed to the window, at a laptop's width and a phone's, on a light page and a dark one. It points with
// a mouse's events, a finger's (held, then slid), the arrow keys, and on the timeline, and reads: which
// period's mark has come up, how tall and where; that the others stand clear of it and none is cut off;
// that the period pointed at is the one under the pointer; where the tip goes; and that no frame is
// asked for once they are still. Its frames run on a clock of the check's own (as checks/covered.js's
// do), so a hidden browser measures the same. A finger's events are sent by the check: it is no test of a
// real touch screen.
//
// Run it in the demo, in a window at least 1040 by 600 CSS pixels, with the mouse kept still:
//
//   1. npm run dev
//   2. in the demo's console: await (await import('/checks/marks.js')).check()
//
// It returns { ok, failed, rows }.

// (as a string: Vite rewrites new URL(.., import.meta.url) as an asset)
const BASE = import.meta.url.replace(/checks\/marks\.js.*$/, '');

/** The page's frames and clock, taken over: `step()` runs those asked for, a frame on, and says how many there were. */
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
  const step = (ms = 1000 / 60) => {
    now += ms;
    const run = queue.splice(0);
    for (const [, f] of run) f(now);
    return run.length;
  };
  return {
    step,
    /** Frames until none is asked for: how many that took. */
    still() {
      for (let n = 0; n < 200; n++) if (!step()) return n;
      return Infinity;
    },
    restore() {
      window.requestAnimationFrame = raf;
      window.cancelAnimationFrame = caf;
      delete performance.now;
      for (const [, f] of queue.splice(0)) raf(f);
    },
  };
}

const FIRST = 1906;
const N = 120;
const FIVE = [1950, 1951, 1952, 1953, 1954];
const MARKS = [1912, 1928, 1936, 1943, ...FIVE, 1978, 1996, 2010, 2025];
const SERIES = { name: 'Invented', first: FIRST, last: FIRST + N - 1, marks: MARKS, place: (i, k) => 0.5 + 0.45 * Math.sin((i + k / 2) / 9) * (1 - k / N) };
/** A block, with air either side: 9 wide in a box 12 wide, all of its 15 high. */
const BLOCK = { box: 12, foot: 15, fill: 'M1.5 0h9v15h-9z' };
const COLOR = [255, 0, 255];
const CSS = '--elnascape-mark-fill:#f0f;--elnascape-mark-stroke-width:0;--elnascape-mark-line:transparent;';
// the package's own sizes (MARKS in src/core.ts), stated here: what the check holds the scape to
const LEAST = 9;
const GROWN = 26;

/** The blocks in a canvas, left to right: each one's middle, width, top and foot, in CSS pixels. A run of columns in the marks' colour is a block. */
function blocks(canvas) {
  const { width: w, height: h } = canvas;
  const dpr = w / canvas.getBoundingClientRect().width;
  const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const cols = [];
  for (let x = 0; x < w; x++) {
    let top = -1;
    let foot = -1;
    for (let y = 0; y < h; y++) {
      const i = 4 * (y * w + x);
      if (px[i + 3] > 127 && COLOR.every((c, j) => Math.abs(px[i + j] - c) < 8)) {
        if (top < 0) top = y;
        foot = y + 1;
      }
    }
    cols.push(top < 0 ? null : { top, foot });
  }
  const out = [];
  for (let x = 0; x < w; x++) {
    if (!cols[x]) continue;
    const from = x;
    let { top, foot } = cols[x];
    // (two that overlap differ in height or foot, or make one block wider than it is tall)
    while (cols[x + 1] && Math.abs(cols[x + 1].top - top) <= dpr && Math.abs(cols[x + 1].foot - foot) <= dpr) {
      x++;
      top = Math.min(top, cols[x].top);
      foot = Math.max(foot, cols[x].foot);
    }
    out.push({ x: (from + x + 1) / 2 / dpr, w: (x + 1 - from) / dpr, top: top / dpr, foot: foot / dpr, h: (foot - top) / dpr });
  }
  return out.filter((b) => b.w > 1);
}

export async function check(options = {}) {
  const o = { src: 'src', ...options };
  if (innerWidth < 1040 || innerHeight < 600) throw new Error(`The window is ${innerWidth} by ${innerHeight}: the check needs 1040 by 600.`);
  const pkg = await import(/* @vite-ignore */ `${BASE}${o.src}/index.ts`);
  const rows = [];
  const say = (what, ok, got) => rows.push({ what, ok: !!ok, got });
  const box = document.createElement('div');
  document.body.append(box);
  const clock = takeOver();
  let scape;
  const round = (v) => Math.round(v * 10) / 10;

  try {
    for (const [name, width, inset] of [
      ['laptop', 980, 60],
      ['phone', 343, 0],
    ]) {
      for (const dark of [false, true]) {
        const at = (what) => `${name}, ${dark ? 'dark' : 'light'}: ${what}`;
        box.style.cssText = `position:fixed;left:10px;top:10px;padding:16px;z-index:1000;background:${dark ? '#14171b' : '#fff'};color:${dark ? '#eee' : '#111'};--elnascape-surface:${dark ? '#14171b' : '#fff'};font:12px/1.5 system-ui;${CSS}`;
        const host = document.createElement('div');
        host.style.width = `${width}px`;
        box.replaceChildren(host);
        const tips = [];
        let reduced = false;
        // (read back from memory: every frame's pixels are)
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, c) {
          return getContext.call(this, type, type === '2d' ? { ...c, willReadFrequently: true } : c);
        };
        try {
          scape = pkg.createScape(host, SERIES, { fillIn: false, inset, maxHeight: 400, reducedMotion: () => reduced, marks: { shape: BLOCK, on: 'edge' } });
        } finally {
          HTMLCanvasElement.prototype.getContext = getContext;
        }
        scape.on('tip', (e) => tips.push(e));
        scape.triangle.setPointerCapture = () => {};
        scape.triangle.hasPointerCapture = () => false;
        clock.still();

        const tri = scape.triangle.getBoundingClientRect();
        const m = scape.measure();
        const x0 = tri.left + (tri.width - m.width) / 2;
        const cw = m.width / N;
        const ch = m.height / N;
        const edge = tri.top + m.top;
        const middle = (p) => x0 + (p - FIRST + 0.5) * cw;
        const overlay = scape.stage.querySelector('.elnascape-overlay');
        const marks = () => blocks(overlay).map((b) => ({ ...b, x: b.x + tri.left }));
        const on = (bs, p) => bs.find((b) => Math.abs(b.x - middle(p)) < Math.max(cw / 2, 1));
        const tallest = (bs) => bs.reduce((a, b) => (b.h > a.h ? b : a), bs[0]);
        const send = (t, type, x, y, more = {}) => t.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 5, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true, composed: true, ...more }));
        const mouse = (x, y) => {
          send(document.elementFromPoint(x, y) ?? document.body, 'pointermove', x, y);
          return clock.still();
        };
        const away = () => {
          send(document.body, 'pointermove', 5, innerHeight - 5);
          return clock.still();
        };
        const show = (b) => b && { x: round(b.x), h: round(b.h), foot: round(b.foot - m.top) };

        // at rest: nothing in the triangle's own canvas, and every mark that has its own room over its period
        const rest = marks();
        const alone = [1912, 1928, 1936, 1943, 1978, 1996, 2010];
        say(at('at rest, marks over their own periods'), alone.every((p) => on(rest, p) && Math.abs(on(rest, p).h - LEAST) < 1), alone.map((p) => show(on(rest, p))));
        say(at('at rest, they stand on the edge'), rest.every((b) => Math.abs(b.foot - m.top + 1) < 1), rest.map((b) => round(b.foot - m.top)));
        say(at('at rest, none in the cells under it'), blocks(scape.triangle).length === 0, blocks(scape.triangle).length);
        say(at('at rest, no frame is asked for'), clock.step() === 0);
        const strip = blocks(scape.timeline.querySelector('canvas'));
        say(at('on the timeline, in its band'), strip.length > 5 && strip.every((b) => b.h >= 5.5 && b.foot <= 20), strip.length);

        // a mouse along the edge: from over it, on it and in the first rows
        for (const dy of [-30, -3, 2, 9]) {
          const bad = [];
          let seen = 0;
          for (const p of [...MARKS, 1920, 1949, 1955, 1966, 2000]) {
            const x = middle(p) + cw * 0.1;
            mouse(x, edge + dy);
            const bs = marks();
            const c = scape.pointed;
            // (in the rows, the stretch under the pointer: pointing is as it was)
            if (!(dy < 0 ? c?.a === p && c.b === p : c && c.a <= p && c.b >= p)) bad.push({ p, pointed: c });
            const t = tallest(bs);
            if (MARKS.includes(p)) {
              const half = (GROWN * 0.8) / 2;
              const near = middle(p) < tri.left + half + 2 || middle(p) > tri.right - half - 2; // (too near the canvas's side for its middle)
              if (Math.abs(t.h - GROWN) > 1 || (near ? Math.abs(t.x - middle(p)) > half + 1 : Math.abs(t.x - middle(p)) > Math.max(cw / 2, 1))) bad.push({ p, up: show(t) });
              else seen++;
              // (its own neighbours clear of it: a gap between it and the next)
              if (!near && bs.some((b) => b !== t && Math.abs(b.x - t.x) < (b.w + t.w) / 2)) bad.push({ p, touched: bs.map(show) });
            } else if (bs.some((b) => b.x - b.w / 2 < middle(p) && b.x + b.w / 2 > middle(p))) bad.push({ p, over: bs.map(show) });
            if (bs.some((b) => b.x - b.w / 2 < tri.left || b.x + b.w / 2 > tri.right || b.top < 0)) bad.push({ p, cut: bs.map(show) });
            const tip = tips.at(-1);
            if (dy < 0 && tip.y < edge - 0.5) bad.push({ p, tip: tip.y - edge });
          }
          say(at(`the mouse ${dy < 0 ? `${-dy} px over` : `${dy} px under`} the edge: each mark comes up in full over its period, or none stands over one without`), !bad.length, bad.length ? bad : seen);
        }
        for (const p of FIVE) {
          mouse(middle(p), edge - 3);
          const five = marks().filter((b) => b.h > LEAST + 1.5);
          say(at(`five in a row, pointing at ${p}: all come up, apart`), five.length >= 5, five.map(show));
        }

        // down into the rows by degrees, then at rest; and no frame once still
        const heights = [1, 6, 12, 16, 20, 24, 28, 34, 44, 80].map((dy) => (mouse(middle(1978), edge + dy), round(tallest(marks()).h)));
        say(at('down into the rows they go back by degrees'), heights[2] > GROWN - 1 && heights.every((h, i) => !i || h <= heights[i - 1] + 0.1) && new Set(heights).size > 3 && heights.at(-1) < LEAST + 1, heights);
        mouse(middle(1952), edge - 3);
        say(at('still, no frame is asked for'), clock.step() === 0);
        // (the pointer moving within the same period, the marks are as they were: the same frame again at most)
        mouse(middle(1952) + cw * 0.2, edge - 5);
        const frames = away();
        say(at('the mouse gone, they go back, in under half a second'), frames > 2 && frames < 30 && JSON.stringify(marks()) === JSON.stringify(rest), frames);

        // motion reduced: at once
        reduced = true;
        send(scape.triangle, 'pointermove', middle(1978), edge + 1);
        clock.step();
        say(at('motion reduced: up in one frame'), Math.abs(tallest(marks()).h - GROWN) < 1 && clock.step() === 0, show(tallest(marks())));
        reduced = false;
        away();

        // the timeline: the period pointed at there
        const tl = scape.timeline.getBoundingClientRect();
        const strips = scape.timeline.querySelector('canvas').getBoundingClientRect();
        mouse(tl.left + 9 + ((1978 - FIRST + 0.5) / N) * (tl.width - 18), strips.top + 10);
        say(at('pointing at the timeline: its mark comes up, the tip under the edge'), Math.abs(tallest(marks()).h - GROWN) < 1 && !!on(marks(), 1978) && tips.at(-1).via === 'timeline' && tips.at(-1).y >= edge - 0.5, show(tallest(marks())));
        send(scape.timeline, 'pointerleave', 5, 5);
        away();

        // the arrow keys: at the top row, a mark up at a time; down a few rows, gone back
        scape.show(1970, 1984, { animate: false });
        clock.still();
        scape.triangle.focus({ focusVisible: true, preventScroll: true });
        clock.still();
        if (document.hasFocus() && scape.pointed) {
          const key = (k) => (scape.triangle.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), clock.still());
          for (let i = 0; i < 20; i++) key('ArrowUp');
          for (let i = 0; i < 8; i++) key('ArrowRight');
          const up = tallest(marks());
          say(at('by the arrow keys'), scape.pointed.a === 1978 && scape.pointed.b === 1978 && Math.abs(up.h - GROWN) < 1, { pointed: scape.pointed, up: show(up) });
        } else rows.push({ what: at('by the arrow keys'), ok: true, got: 'not checked: the window has no focus' });
        scape.triangle.blur();
        scape.showAll({ animate: false });
        clock.still();
        say(at('back from a zoom, at rest as before'), JSON.stringify(marks()) === JSON.stringify(rest));

        // a zoom to a run whose first is at the triangle's corner, with marks before it out of sight: over
        // their own periods at rest, the one pointed at come up, and again with the series given anew
        scape.show(1951, 1970, { animate: false });
        clock.still();
        const wide = m.width / 20;
        const over = (p) => x0 + (p - 1951 + 0.5) * wide;
        const there = (bs, p) => bs.find((b) => Math.abs(b.x - over(p)) < 1.5);
        const four = [1951, 1952, 1953, 1954];
        const zoomed = marks();
        say(at('zoomed, only the marks shown, over their own periods'), zoomed.length === 4 && four.every((p) => there(zoomed, p)), zoomed.map(show));
        mouse(over(1952), edge + 2);
        const up2 = marks();
        say(at('zoomed, pointing at one of them'), up2.length === 4 && there(up2, 1952) && Math.abs(tallest(up2).h - GROWN) < 1 && tallest(up2) === there(up2, 1952), up2.map(show));
        scape.setSeries({ ...SERIES, name: 'Invented (renamed)' }, { a: 1951, b: 1970, animate: false });
        clock.step();
        say(at('the series renamed under a mouse at rest: the marks stay as they are'), JSON.stringify(marks()) === JSON.stringify(up2), marks().map(show));
        // a fade to another series, and the camera's glide: the marks go back, and come up again at its end
        scape.setSeries(SERIES, { a: 1951, b: 1970 });
        clock.step();
        const n = clock.still();
        say(at('a change of series, faded: they come up again at its end'), n > 20 && JSON.stringify(marks()) === JSON.stringify(up2), { frames: n, up: marks().map(show) });
        scape.showAll();
        clock.still();
        away();
        say(at('the camera back over every period, at rest as before'), JSON.stringify(marks()) === JSON.stringify(rest), marks().map(show));

        // a finger held, then slid along the five: each comes up in turn, and the tip's box takes them in
        const finger = { pointerType: 'touch', button: 0, buttons: 1 };
        send(scape.triangle, 'pointerdown', middle(1949), edge + 3, finger);
        await new Promise((r) => setTimeout(r, 420));
        const each = [];
        for (const p of FIVE) {
          send(scape.triangle, 'pointermove', middle(p), edge + 1, finger);
          clock.still();
          const bs = marks().filter((b) => b.h > LEAST + 1.5);
          const t = tallest(bs);
          const { around, via } = tips.at(-1);
          const top = edge + (Math.min(...bs.map((b) => b.top)) - m.top);
          each.push({ p, via, pointed: scape.pointed?.a, up: show(t), clear: around.top <= top + 1 && around.left <= Math.min(...bs.map((b) => b.x - b.w / 2)) + 1 && around.right >= Math.max(...bs.map((b) => b.x + b.w / 2)) - 1 });
        }
        say(at('a finger held and slid'), each.every((e) => e.via === 'hold' && e.pointed === e.p && Math.abs(e.up.h - GROWN) < 1 && e.clear), each);
        send(scape.triangle, 'pointerup', middle(1954), edge + 1, { ...finger, buttons: 0 });
        clock.still();
        say(at('the finger lifted, its period stays pointed at and its mark up'), Math.abs(tallest(marks()).h - GROWN) < 1 && scape.pointed?.a === 1954);

        scape.destroy();
      }
    }

    // where a host asks for the edge without a funnel, the band over it makes room
    box.style.width = '700px';
    box.replaceChildren();
    for (const [marks, want] of [
      [undefined, 20],
      [{ shape: BLOCK }, 20],
      [{ shape: BLOCK, on: 'edge' }, 35],
    ]) {
      const host = document.createElement('div');
      box.append(host);
      const s = pkg.createScape(host, SERIES, { fillIn: false, funnel: false, maxHeight: 60, marks });
      const { top } = s.measure();
      say(`no funnel, marks ${marks ? (marks.on ?? 'in the cells') : 'as ever'}: the band over the triangle`, top === want && pkg.bandAbove(false, marks) === want, top);
      s.destroy();
    }
  } finally {
    clock.restore();
    box.remove();
  }
  const failed = rows.filter((r) => !r.ok);
  return { ok: !failed.length, failed, rows };
}
