// The demo: a host around the scape. It picks the measure, the area, the comparison and the look,
// writes what is pointed at, and keeps a grid of thumbnails; the scape draws and is operated.

import { createScape, createThumbnails, createTip, DEFAULT_LOOK, gapOf, legendGradient, MOTION, paletteOf, PALETTES, SCALES, SHAPES, ASPECT, type Look, type MarkOptions, type PaletteName, type Scale, type Shape } from '../src/index.ts';
import { STYLED_OPTIONS } from './styled.ts';
import { STAR } from './star.ts';
import { areaSeries, COMPARISONS, ENDS, MARKED, MEASURES, meanWords, placeWords, yearLabels, type AreaSeries, type ClimateData, type Comparison, type Marked, type Measure } from './samples.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const DATA = '../samples/nclimdiv.json';
const fill = (sel: HTMLSelectElement, items: [string, string][], value?: string) => {
  sel.replaceChildren(...items.map(([v, t]) => new Option(t, v)));
  if (value !== undefined) sel.value = value;
};
const measureSel = $<HTMLSelectElement>('measure');
const areaSel = $<HTMLSelectElement>('area');
const cmpSel = $<HTMLSelectElement>('cmp');
const palSel = $<HTMLSelectElement>('palette');
const scaleSel = $<HTMLSelectElement>('scale');
const shapeSel = $<HTMLSelectElement>('shape');
const linesSel = $<HTMLSelectElement>('lines');
/** The look's lines, as the Lines picker says: none, where a place crosses the middle, or the quartiles. */
const linesOf = (): Look['lines'] => (linesSel.value === 'middle' ? true : linesSel.value === 'quartiles' ? [0.25, 0.5, 0.75] : undefined);
const depthSel = $<HTMLSelectElement>('depth');
const readerSel = $<HTMLSelectElement>('reader');
const allBtn = $<HTMLButtonElement>('all');
const arriveSel = $<HTMLSelectElement>('arrive');
const marksSel = $<HTMLSelectElement>('marks');
const markedSel = $<HTMLSelectElement>('marked');
/** How the marked years are drawn, as the Marks picker says: the package's dots, or this host's own star; in the cells or on the edge. */
const MARK_STYLES: Record<string, MarkOptions | undefined> = {
  '': undefined,
  edge: { shape: STAR, on: 'edge' },
  'dots-edge': { on: 'edge' },
  cells: { shape: STAR },
};
fill(measureSel, Object.entries(MEASURES) as [string, string][]);
fill(cmpSel, Object.entries(COMPARISONS) as [string, string][]);
fill(markedSel, Object.entries(MARKED) as [string, string][]);
fill(palSel, Object.keys(PALETTES).map((p) => [p, p]));
fill(scaleSel, SCALES.map((s) => [s, s]));
fill(shapeSel, SHAPES.map((s) => [s, s]));
// The depth: the host's own control for it (the scape's handle on the triangle's right side is the other)
const DEPTHS: [string, string][] = [['', 'every one'], ...[5, 10, 20, 30, 50].map((n): [string, string] => [String(n), `${n} years`])];
fill(depthSel, DEPTHS);
/** The picker showing the scape's depth, with an entry of its own for one the reader dragged to. */
function showDepth(depth: number | null): void {
  const v = depth === null ? '' : String(depth);
  if (![...depthSel.options].some((o) => o.value === v)) fill(depthSel, [...DEPTHS, [v, `${v} years`]].sort((x, y) => (+x[0] || 0) - (+y[0] || 0)) as [string, string][]);
  depthSel.value = v;
}

let comparison: Comparison = 'own';
let measure: Measure = 'temperature';
let look: Look = DEFAULT_LOOK;
const styleSel = $<HTMLSelectElement>('style');
/** The page's style for the scape: the package's own (no settings), or a host's own (its CSS class and its options). */
const styleOf = (name: string) => (name === 'styled' ? STYLED_OPTIONS : { look: DEFAULT_LOOK, aspect: ASPECT, motion: MOTION });
const theme = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

let data: ClimateData;
let series: AreaSeries[] = [];
let scape: ReturnType<typeof createScape> | null = null;
let thumbs = createThumbnails({ look });

const log = (line: string) => {
  const el = $('log');
  el.textContent = `${line}\n${el.textContent}`.split('\n').slice(0, 30).join('\n');
};

/** The areas in the picker's and the grid's order: the whole, the regions, then the states. */
const ORDER = { nation: 0, region: 1, state: 2 };
const sorted = () => [...series].sort((x, y) => ORDER[x.area.kind] - ORDER[y.area.kind] || x.area.name.localeCompare(y.area.name));

function useMeasure(next: Measure): void {
  measure = next;
  series = data.areas.map((_, i) => areaSeries(data, i, measure, () => comparison, markedSel.value as Marked));
  fill(areaSel, sorted().map((s) => [s.area.code, s.area.kind === 'region' ? `${s.area.name} (region)` : s.area.name]));
  const [low, high] = ENDS[measure];
  $('low').textContent = low;
  $('high').textContent = high;
  buildGrid();
}

function current(): AreaSeries {
  return scape!.series as AreaSeries;
}

const years = (a: number, b: number) => (a === b ? String(a) : `${a} to ${b} (${b - a + 1} years)`);

/** The words under the triangle: what is pointed at, else the years shown. */
function read(): void {
  if (!scape) return;
  const s = current();
  const c = scape.pointed ?? scape.selection;
  const a = Math.max(c.a, s.first);
  const b = Math.min(c.b, s.last);
  $('rank').textContent = placeWords(s, a, b, comparison);
  $('what').textContent = `${s.name}, ${years(a, b)}: ${meanWords(s, a, b)}`;
  $('swatch').style.background = scape.colorOf({ a, b }) ?? 'transparent';
}

/** The scape's tooltip: the words for a stretch, and, for a marked year, that it is, after the mark's own shape. */
const tipNow = () =>
  createTip(
    (cell) => {
      const s = current();
      const marked = cell.a === cell.b && s.marks!.some((m) => (typeof m === 'number' ? m : m.period) === cell.a);
      const among = markedSel.value === 'ten' ? `One of the ten ${measure === 'temperature' ? 'warmest' : 'wettest'}` : 'A record year';
      return { title: placeWords(s, cell.a, cell.b, comparison), text: `${years(cell.a, cell.b)}: ${meanWords(s, cell.a, cell.b)}`, lines: marked ? [among] : [] };
    },
    { mark: MARK_STYLES[marksSel.value]?.shape === STAR ? STAR : undefined },
  );

function showArea(s: AreaSeries, a?: number, b?: number): void {
  areaSel.value = s.area.code;
  $('name').textContent = s.area.name;
  const { what } = data.elements[measure];
  $('names').textContent = `${MEASURES[measure]}: the ${what}. Marks: ${markedSel.value === 'ten' ? `the ten ${measure === 'temperature' ? 'warmest' : 'wettest'} years` : 'the record years'}.`;
  for (const li of $('grid').children) (li.firstElementChild as HTMLElement).setAttribute('aria-current', String((li as HTMLElement).dataset.code === s.area.code));
  if (!scape) {
    scape = createScape($('scape'), s, {
      look,
      labels: yearLabels,
      // the reader's own depth: off unless a host turns it on (the Reader's depth picker)
      depthHandle: !!readerSel.value,
      clickRows: !!readerSel.value,
      marks: MARK_STYLES[marksSel.value],
      tip: tipNow(),
    });
    scape.on('settle', (e) => {
      log(`settle ${e.a}-${e.b} ${e.cause}${e.step ? ' (a step)' : ''}`);
      allBtn.disabled = e.a === current().first && e.b === current().last;
      read();
    });
    scape.on('select', read);
    scape.on('point', (e) => {
      if (e.cell) log(`point ${e.cell.a}-${e.cell.b} by ${e.via}`);
      read();
    });
    scape.on('cursor', (e) => log(`cursor ${e.cell.a}-${e.cell.b}`));
    scape.on('depth', (e) => {
      if (e.done) log(`depth ${e.depth ?? 'every row'} ${e.cause}${e.step ? ' (a step)' : ''}`);
      showDepth(e.depth);
    });
    // a click in the panel that is not the scape's own
    $('scape').closest('.panel')!.addEventListener('click', (e) => {
      if (!scape!.isOwnClick(e as MouseEvent)) log('a click on the panel (not the scape’s)');
    });
  } else scape.setSeries(s, { a, b, animate: arriveSel.value !== 'at-once' });
  $('gapkey').hidden = !scape.hasGaps();
  read();
}

function buildGrid(): void {
  const grid = $('grid');
  for (const li of grid.querySelectorAll('canvas')) thumbs.remove(li);
  grid.replaceChildren(
    ...sorted().map((s) => {
      const li = document.createElement('li');
      li.dataset.code = s.area.code;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      const canvas = document.createElement('canvas');
      b.append(canvas, s.area.name);
      b.addEventListener('click', () => showArea(s));
      li.append(b);
      thumbs.add(canvas, s);
      return li;
    }),
  );
}

function setLook(next: Look): void {
  look = next;
  palSel.value = typeof look.palette === 'string' ? look.palette : '';
  scaleSel.value = look.scale;
  shapeSel.value = look.shape;
  scape?.setLook(look);
  thumbs.setLook(look);
  $('ramp').style.background = legendGradient(look, theme());
  $('gapkey').style.setProperty('--gap', gapOf(paletteOf(look), theme()));
  read();
}

async function load(url: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) {
    log(`${url}: ${res.status}`);
    return;
  }
  data = (await res.json()) as ClimateData;
  useMeasure(measure);
  showArea(series.find((s) => s.area.kind === 'nation') ?? series[0]);
}

measureSel.addEventListener('change', () => {
  const going = current().area.code;
  const { a, b } = scape!.selection;
  useMeasure(measureSel.value as Measure);
  showArea(series.find((s) => s.area.code === going)!, a, b);
});
areaSel.addEventListener('change', () => showArea(series.find((s) => s.area.code === areaSel.value)!));
cmpSel.addEventListener('change', () => {
  comparison = cmpSel.value as Comparison;
  scape?.placesChanged();
  thumbs.placesChanged();
  $('gapkey').hidden = !scape?.hasGaps();
  read();
});
for (const sel of [palSel, scaleSel, shapeSel, linesSel]) {
  sel.addEventListener('change', () => setLook({ palette: palSel.value as PaletteName, scale: scaleSel.value as Scale, shape: shapeSel.value as Shape, lines: linesOf() }));
}
// how marked years are drawn, and which are
marksSel.addEventListener('change', () => scape?.setOptions({ marks: MARK_STYLES[marksSel.value], tip: tipNow() }));
markedSel.addEventListener('change', () => {
  const { code } = current().area;
  const { a, b } = scape!.selection;
  useMeasure(measure);
  showArea(series.find((s) => s.area.code === code)!, a, b);
});
allBtn.addEventListener('click', () => scape?.showAll());
// The area shown under another name, with the same places and years: a new series for the scape,
// given at once, since its picture is the same
$('rename').addEventListener('click', () => {
  if (!scape) return;
  const s = current();
  const name = s.name!.endsWith(' (renamed)') ? s.name!.slice(0, -' (renamed)'.length) : `${s.name} (renamed)`;
  const renamed: AreaSeries = { ...s, name };
  const { a, b } = scape.selection;
  $('name').textContent = name;
  scape.setSeries(renamed, { a, b, animate: false });
  log(`renamed: ${scape.triangle.getAttribute('aria-label')}`);
});
depthSel.addEventListener('change', () => scape?.setDepth(depthSel.value ? +depthSel.value : null));
readerSel.addEventListener('change', () => scape?.setOptions({ depthHandle: !!readerSel.value, clickRows: !!readerSel.value }));
// the rows under the cut faint (the package's default) or hidden: CSS, as all of its look
$<HTMLSelectElement>('below').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value;
  document.querySelector('main')!.style.setProperty('--elnascape-below-depth', v || null);
  scape?.refreshTheme();
});
// the rows' labels under the cut: the scape's own (half, or none with the rows hidden), or as those above
$<HTMLSelectElement>('belowlabels').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value;
  document.querySelector('main')!.style.setProperty('--elnascape-below-depth-labels', v || null);
  scape?.refreshTheme();
});
// which rows are labelled: the scape's own, or the host's list
$<HTMLSelectElement>('rowmarks').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value;
  scape?.setOptions({ rows: v ? v.split(',').map(Number) : undefined });
});
styleSel.addEventListener('change', () => {
  const st = styleOf(styleSel.value);
  document.querySelector('main')!.classList.toggle('styled', styleSel.value === 'styled');
  scape?.setOptions({ aspect: st.aspect, motion: st.motion });
  scape?.refreshTheme();
  thumbs.destroy();
  thumbs = createThumbnails({ look: { ...st.look, lines: linesOf() }, aspect: st.aspect });
  buildGrid();
  setLook({ ...st.look, lines: linesOf() });
});

setLook(look);
void load(DATA);

// for checks from the browser's console: the scape, the thumbnails, and a way to show an area
Object.assign(window, {
  demo: {
    get scape() {
      return scape;
    },
    get thumbs() {
      return thumbs;
    },
    show(code: string, m: Measure = measure) {
      if (m !== measure) {
        measureSel.value = m;
        useMeasure(m);
      }
      showArea(series.find((s) => s.area.code === code)!);
    },
  },
});
