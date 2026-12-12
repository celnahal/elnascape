// However few periods are chosen, the stretch can be slid (0.3.0). Between the timeline's handles is
// always room to take hold of it, its dates slide it too, and the handles still resize it; what is
// chosen is never under a handle, at the ends of the timeline either.
//
// It makes a scape of its own, of 1,570 invented months (each under half a pixel of the timeline), in a
// box fixed to the window, at a page's width and a phone's. For stretches of 1 month to all of them it
// asks the page what is on top at each pixel along the timeline (elementFromPoint). Then it drags, with
// a mouse's events and a finger's, from what is on top where the drag begins, and reads the periods
// chosen. Its frames run on a clock of the check's own (as checks/covered.js's do), so a hidden browser
// measures the same. A finger's events are sent by the check: it is no test of a real touch screen.
//
// Run it in the demo, in a window at least 700 by 500 CSS pixels:
//
//   1. npm run dev
//   2. in the demo's console: await (await import('/checks/slide.js')).check()
//
// It returns { ok, failed, rows }. Against a copy of src from before 0.3.0 (checks/old-new.js says how
// to make one), the rows marked `fixed` fail, and the others pass: check({ src: 'checks/out/old/src' }).

// (as a string: Vite rewrites new URL(.., import.meta.url) as an asset)
const BASE = import.meta.url.replace(/checks\/slide\.js.*$/, '');

/** The page's frames, taken over: `step()` runs those asked for, a frame on. */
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
  return {
    step() {
      now += 1000 / 60;
      for (const [, f] of queue.splice(0)) f(now);
    },
    restore() {
      window.requestAnimationFrame = raf;
      window.cancelAnimationFrame = caf;
      for (const [, f] of queue.splice(0)) raf(f);
    },
  };
}

const N = 1570;
const FIRST = 1895 * 12; // a month, as a number: January 1895
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const SERIES = { name: 'Invented months', first: FIRST, last: FIRST + N - 1, place: (i, k) => 0.5 + 0.45 * Math.sin((i + k / 2) / 40) * (1 - k / N) };
const LABELS = { period: (p) => `${MONTHS[p % 12]} ${Math.floor(p / 12)}`, tick: (p) => String(Math.floor(p / 12)) };
const GAP = 24; // HANDLE_GAP, stated here: what the check holds the scape to

export async function check(options = {}) {
  const o = { src: 'src', ...options };
  if (innerWidth < 700 || innerHeight < 500) throw new Error(`The window is ${innerWidth} by ${innerHeight}: the check needs 700 by 500.`);
  const pkg = await import(/* @vite-ignore */ `${BASE}${o.src}/index.ts`);
  // the stylesheet of the copy checked: the handles' targets are its too
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${BASE}${o.src}/style.css` });
  const others = [...document.querySelectorAll('link[href$="src/style.css"], style[data-vite-dev-id$="src/style.css"]')];
  for (const el of others) el.disabled = true;
  document.head.append(link);
  await new Promise((r) => ((link.onload = r), (link.onerror = r)));

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:10px;top:10px;padding:20px;z-index:1000;background:Canvas;color:CanvasText;font:15px/1.5 system-ui';
  document.body.append(box);
  const clock = takeOver();
  const rows = [];
  let scape;

  const say = (what, ok, got, fixed = false) => rows.push({ what, ok, got, ...(fixed ? { fixed: true } : {}) });
  const $ = (cls) => scape.timeline.querySelector(`.elnascape-${cls}`);
  const boxOf = (cls) => $(cls).getBoundingClientRect();
  const chosen = () => ({ a: scape.selection.a - FIRST, b: scape.selection.b - FIRST });
  const choose = (a, b) => {
    scape.show(FIRST + a, FIRST + b, { animate: false });
    clock.step();
    clock.step();
  };
  /** A drag by `dx`, in steps, from what is on top at a point: the periods chosen after the first few pixels, and at its end. */
  const drag = (x, y, dx, pointerType) => {
    const on = document.elementFromPoint(x, y);
    const send = (t, type, at) => t.dispatchEvent(new PointerEvent(type, { clientX: at, clientY: y, pointerId: 77, pointerType, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
    send(on, 'pointerdown', x);
    let began = null;
    const steps = Math.max(1, Math.round(Math.abs(dx) / 4));
    for (let i = 1; i <= steps; i++) {
      send(scape.timeline, 'pointermove', x + (dx * i) / steps);
      clock.step();
      began ??= chosen();
    }
    send(scape.timeline, 'pointerup', x + dx);
    clock.step();
    return { began, ended: chosen() };
  };
  const mid = (r) => (r.left + r.right) / 2;

  try {
    for (const width of [640, 320]) {
      const host = document.createElement('div');
      host.style.width = `${width}px`;
      box.replaceChildren(host);
      scape = pkg.createScape(host, SERIES, { fillIn: false, reducedMotion: true, maxHeight: 160, labels: LABELS });
      // (an event the check sends has no pointer to capture)
      scape.timeline.setPointerCapture = () => {};
      scape.timeline.hasPointerCapture = () => false;
      await new Promise((r) => setTimeout(r, 50));
      clock.step();
      const at = (name) => `${width} px: ${name}`;
      const perMonth = (width - 18) / N;

      // what is on top, pixel by pixel, for stretches of every size, in the middle and at both ends
      let room = Infinity;
      let hidden = 0;
      let resizes = Infinity;
      for (const size of [1, 2, 6, 12, 14, 24, 36, 48, 60, 72, 84, 96, 108, 120, 180, 240, 480, 960]) {
        for (const a of [0, Math.floor((N - size) / 2), N - size]) {
          choose(a, a + size - 1);
          const band = boxOf('band');
          const y = (band.top + band.bottom) / 2;
          let slides = 0;
          const takes = { a: 0, b: 0 };
          for (let x = Math.floor(band.left) - 30; x < band.right + 30; x++) {
            const t = document.elementFromPoint(x + 0.5, y);
            if (t === $('band')) slides++;
            else if (t === $('handle--a')) takes.a++;
            else if (t === $('handle--b')) takes.b++;
          }
          room = Math.min(room, slides);
          resizes = Math.min(resizes, takes.a, takes.b);
          // the periods chosen, clear of the handles as drawn (their borders are the page's)
          const tl = scape.timeline.getBoundingClientRect();
          const from = tl.left + 9 + a * perMonth;
          const to = from + size * perMonth;
          if (to - from <= GAP && (boxOf('handle--a').right > from + 1 || boxOf('handle--b').left < to - 1)) hidden++;
        }
      }
      // (a pixel less than the gap: the handles stand between pixels)
      say(at('room to slide it by, the least of any stretch'), room >= GAP - 1, `${room} px`, true);
      say(at('room to resize it by, the least either handle has'), resizes >= 14, `${resizes} px`, true);
      say(at('stretches a handle covers'), hidden === 0, hidden, true);

      for (const type of ['mouse', 'touch']) {
        const how = (name) => at(`${name}, by ${type}`);
        const year = () => choose(720, 731);
        const y = () => (boxOf('band').top + boxOf('band').bottom) / 2;
        const dates = () => (boxOf('tag--a').top + boxOf('tag--a').bottom) / 2;
        const by = Math.round(60 / perMonth);
        let d;

        year();
        d = drag(mid(boxOf('band')), y(), 60, type).ended;
        say(how('a year slid by its middle'), d.b - d.a === 11 && Math.abs(d.a - 720 - by) <= 1, d, true);
        year();
        d = drag(boxOf('tag--a').left + 6, dates(), 60, type).ended;
        say(how('a year slid by its dates'), d.b - d.a === 11 && Math.abs(d.a - 720 - by) <= 1, d, true);
        year();
        d = drag(mid(boxOf('band')), y(), -2000, type).ended;
        say(how('a year slid past the start stops there, a year'), d.a === 0 && d.b === 11, d, true);
        d = drag(mid(boxOf('band')), y(), 2000, type).ended;
        say(how('from the start, slid past the end stops there, a year'), d.a === N - 12 && d.b === N - 1, d, true);

        // the handles: nothing jumps as a drag begins (4 pixels are the first step), and the end comes under the pointer
        const near = Math.ceil(5 / perMonth) + 1;
        for (const [name, way] of [
          ['b', 1],
          ['a', -1],
        ]) {
          year();
          const x = mid(boxOf(`handle--${name}`));
          const { began, ended } = drag(x, y(), way * 100, type);
          const end = (s) => (name === 'b' ? s.b + 1 : s.a);
          const was = name === 'b' ? 732 : 720;
          const fixed = name === 'b' ? ended.a === 720 : ended.b === 731;
          say(how(`handle ${name} begins where its end was`), Math.abs(end(began) - was) <= near, began);
          const pointer = (x + way * 100 - scape.timeline.getBoundingClientRect().left - 9) / perMonth;
          say(how(`handle ${name} widens a year, its end under the pointer, the other still`), fixed && Math.abs(end(ended) - pointer) <= 1, ended, name === 'a'); // (before, b lay over a)
        }
        year();
        d = drag(mid(boxOf('handle--b')), y(), -100, type).ended;
        say(how('handle b dragged past a: they trade places'), d.b === 720 && d.a < 600, d);

        // dates apart: each drags its end
        choose(400, 1200);
        d = drag(mid(boxOf('tag--a')), dates(), 40, type).ended;
        say(how('the first date drags the first period'), d.b === 1200 && Math.abs(d.a - 400 - 40 / perMonth) <= 1, d);
        choose(400, 1200);
        d = drag(mid(boxOf('tag--b')), dates(), -40, type).ended;
        say(how('the last date drags the last period'), d.a === 400 && Math.abs(d.b - 1200 + 40 / perMonth) <= 1, d);

        // every period: dragging across it chooses the periods dragged over, as ever
        choose(0, N - 1);
        const tl = scape.timeline.getBoundingClientRect();
        d = drag(tl.left + 100, y(), 60, type).ended;
        say(how('across the whole series: the periods dragged over'), Math.abs(d.a - 91 / perMonth) <= 1 && Math.abs(d.b - 151 / perMonth) <= 1, d);
      }

      // the keys: the band slides, and is no stop for Tab where it has nowhere to go
      const key = (k) => {
        $('band').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        clock.step();
        return chosen();
      };
      choose(720, 731);
      const keys = ['ArrowRight', 'PageUp', 'ArrowLeft', 'Home', 'PageDown', 'End', 'ArrowRight'].map((k) => key(k).a);
      say(at('the band’s keys slide a year'), keys.join() === [721, 731, 730, 0, 0, N - 12, N - 12].join() && chosen().b === N - 1, keys.join(), true);
      const stop = $('band').tabIndex;
      choose(0, N - 1);
      say(at('the band takes Tab only with somewhere to slide'), stop === 0 && $('band').tabIndex === -1, [stop, $('band').tabIndex].join(), true);
      scape.destroy();
      scape = null;
    }
  } finally {
    scape?.destroy();
    clock.restore();
    box.remove();
    link.remove();
    for (const el of others) el.disabled = false;
  }
  const failed = rows.filter((r) => !r.ok);
  return { ok: failed.length === 0, failed, rows };
}
