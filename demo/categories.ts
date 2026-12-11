// The categories demo: a host drawing who leads every stretch. Its data is invented (kinds whose share
// of something rises and falls in fads, from a seed), and every word is the host's: the kinds' names,
// the legend, what a stretch means. The scape, the thumbnails and the SVG draw; the host says, for each
// stretch, which kind led it and by how much.

import { categoryColors, createScape, createThumbnails, createTip, DEFAULT_LOOK, type CategorySeries, type Look, type Shape, type Theme } from '../src/index.ts';
import { renderSvg } from '../src/svg.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KINDS = ['Amber', 'Basalt', 'Cobalt', 'Dune', 'Ember', 'Fern', 'Garnet', 'Heron', 'Iris', 'Jade', 'Kestrel', 'Lumen'];

/** A seeded random number from 0 to 1 (mulberry32). */
function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Each kind's share of each period: two to four fads a kind over a low floor, and some noise. */
function fads(kinds: number, n: number, seed: number): number[][] {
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
  return pop.map((row) => row.map((v, t) => v / totals[t]));
}

/** An invented world: who leads every stretch (the largest mean share over it), and by how much. */
type World = CategorySeries & { readonly seed: number; readonly kinds: number; leader(a: number, b: number): { kind: number; share: number; lead: number } };

let paled = false;
function world(seed: number, kinds: number, n: number): World {
  const shares = fads(kinds, n, seed);
  const cum = shares.map((row) => row.reduce((c, v) => (c.push(c[c.length - 1] + v), c), [0]));
  const leader = (i: number, k: number) => {
    let kind = 0;
    let best = -1;
    let next = -1;
    for (let e = 0; e < kinds; e++) {
      const v = (cum[e][i + k + 1] - cum[e][i]) / (k + 1);
      if (v > best) [next, best, kind] = [best, v, e];
      else if (v > next) next = v;
    }
    return { kind, share: best, lead: best - next };
  };
  // full colour at a lead of a fifth of the share the leader holds: the host's own choice
  return {
    seed,
    kinds,
    first: 1,
    last: n,
    name: `World ${seed}`,
    category: (i, k) => leader(i, k).kind,
    strength: (i, k) => {
      if (!paled) return null;
      const l = leader(i, k);
      return Math.min(1, l.lead / (l.share / 5));
    },
    leader: (a, b) => leader(a - 1, b - a),
  };
}

// ---------------------------------------------------------------- the page
const lengthSel = $<HTMLSelectElement>('length');
const kindsSel = $<HTMLSelectElement>('kinds');
const linesSel = $<HTMLSelectElement>('lines');
const strengthSel = $<HTMLSelectElement>('strength');
const shapeSel = $<HTMLSelectElement>('shape');
const themeSel = $<HTMLSelectElement>('theme');
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const theme = (): Theme => (themeSel.value === 'light' || themeSel.value === 'dark' ? themeSel.value : darkQuery.matches ? 'dark' : 'light');
const lookNow = (): Look => ({ ...DEFAULT_LOOK, shape: shapeSel.value as Shape, lines: linesSel.value === 'on' });

let look = lookNow();
let worlds: World[] = [];
let shown: World;
const words = (w: World, a: number, b: number) => {
  const l = w.leader(a, b);
  const name = l.kind < 8 ? KINDS[l.kind] : `${KINDS[l.kind]} (any other)`;
  return { name, text: `${a === b ? `period ${a}` : `periods ${a} to ${b}`}`, lead: `${(l.share * 100).toFixed(1)}% of all, ahead by ${(l.lead * 100).toFixed(1)} points` };
};
const thumbs = createThumbnails({ look });
const scape = createScape($('scape'), worldsFor()[0], {
  look,
  labels: { kind: 'who leads every stretch', name: (s) => `${s.name}: who leads every stretch`, row: (length, whole) => (whole ? `all ${length}` : `${length} periods`) },
  tip: createTip((cell) => {
    const w = words(shown, cell.a, cell.b);
    return { title: `${w.name} leads`, text: w.text, lines: [w.lead] };
  }),
});
shown = scape.series as World;

function worldsFor(): World[] {
  const n = +lengthSel.value;
  const kinds = +kindsSel.value;
  worlds = Array.from({ length: 8 }, (_, i) => world(11 + i, kinds, n));
  return worlds;
}

function read(): void {
  const c = scape.pointed ?? scape.selection;
  const w = words(shown, c.a, c.b);
  $('rank').textContent = `${w.name} leads`;
  $('what').textContent = `${w.text}: ${w.lead}`;
  $('swatch').style.background = scape.colorOf(c) ?? 'transparent';
}

/** The legend: a swatch for each kind there is (from the look's own colours), any other, and how strong is full. */
function legend(): void {
  const c = categoryColors(look, theme());
  const kinds = +kindsSel.value;
  const keys: [string, string][] = KINDS.slice(0, Math.min(kinds, c.colors.length)).map((name, i) => [name, c.colors[i]]);
  if (kinds > c.colors.length) keys.push([`any other (${KINDS.slice(c.colors.length, kinds).join(', ')})`, c.other]);
  $('keys').replaceChildren(
    ...keys.map(([name, color]) => {
      const span = document.createElement('span');
      span.className = 'gapkey';
      span.style.setProperty('--gap', color);
      span.append(document.createElement('i'), name);
      return span;
    }),
  );
  $('paled').hidden = !paled;
  if (paled) $('pale').style.background = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((t) => categoryColors(look, theme(), t).colors[0]).join(', ')})`;
}

function svg(): void {
  $('svg').innerHTML = renderSvg(shown, { look, id: 'world-svg', title: `${shown.name}: who leads every stretch`, colors: themeSel.value === 'light' || themeSel.value === 'dark' ? themeSel.value : 'auto' });
}

function show(w: World): void {
  shown = w;
  $('name').textContent = `${w.name}: ${w.kinds} kinds over ${w.last} periods`;
  if (scape.series !== w) scape.setSeries(w);
  for (const li of $('grid').children) (li.firstElementChild as HTMLElement).setAttribute('aria-current', String((li as HTMLElement).dataset.seed === String(w.seed)));
  svg();
  read();
}

function grid(): void {
  for (const c of $('grid').querySelectorAll('canvas')) thumbs.remove(c);
  $('grid').replaceChildren(
    ...worlds.map((w) => {
      const li = document.createElement('li');
      li.dataset.seed = String(w.seed);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      const canvas = document.createElement('canvas');
      b.append(canvas, w.name ?? `World ${w.seed}`);
      b.addEventListener('click', () => show(w));
      li.append(b);
      thumbs.add(canvas, w);
      return li;
    }),
  );
}

function setLook(): void {
  look = lookNow();
  scape.setLook(look);
  thumbs.setLook(look);
  legend();
  svg();
}

scape.on('point', read);
scape.on('select', read);
scape.on('settle', read);
for (const sel of [lengthSel, kindsSel]) {
  sel.addEventListener('change', () => {
    worldsFor();
    grid();
    legend();
    show(worlds[0]);
  });
}
for (const sel of [linesSel, shapeSel]) sel.addEventListener('change', setLook);
// plain or paled: the host's own flag, read inside `strength`, and a crossfade to the new colours
strengthSel.addEventListener('change', () => {
  paled = strengthSel.value === 'lead';
  // pale cells meet in pale seams: lines in the ink read better there (CSS, as all of the look)
  document.querySelector('main')!.style.setProperty('--elnascape-lines', paled ? 'color-mix(in srgb, currentColor 70%, transparent)' : null);
  scape.refreshTheme();
  scape.placesChanged();
  thumbs.placesChanged();
  legend();
  svg();
  read();
});
themeSel.addEventListener('change', () => {
  // the scape's colours for a light or a dark page (the page itself follows the reader's system)
  const t = themeSel.value as 'auto' | Theme;
  scape.setOptions({ theme: t });
  thumbs.setTheme(t);
  legend();
  svg();
});
$('all').addEventListener('click', () => scape.showAll());

grid();
legend();
show(worlds[0]);

// for checks from the browser's console
Object.assign(window, { demo: { scape, thumbs, worlds: () => worlds, show } });
