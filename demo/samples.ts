// The demo's data (samples/nclimdiv.json: NOAA's annual temperature and precipitation for the 48
// contiguous states, nine climate regions and the whole, samples/README.md) as series for elnascape:
// what a host does with its own data. Every word and every rule here is the host's, not the package's:
// how a stretch is placed (two ways), which end of the palette is warm or wet, how years are named.
// It works as a template for any host whose data is a number per period.

import type { Series } from '../src/core.ts';

export type Measure = 'temperature' | 'precipitation';
export type Area = { code: string; name: string; kind: 'state' | 'region' | 'nation'; temperature: number[]; precipitation: number[] };
export type ClimateData = {
  source: string;
  first: number;
  last: number;
  elements: Record<Measure, { unit: string; what: string }>;
  areas: Area[];
};

/** Whom a stretch is compared with: every stretch as long in the area's own history (the default), or the 48 states over the same years. */
export type Comparison = 'own' | 'states';
export const COMPARISONS: Record<Comparison, string> = { own: 'Its own history', states: 'The 48 states, the same years' };
/** Which years are marked: the two records, or the ten warmest (or wettest), many of them in a row. */
export type Marked = 'records' | 'ten';
export const MARKED: Record<Marked, string> = { records: 'the two records', ten: 'the ten warmest or wettest' };
export const MEASURES: Record<Measure, string> = { temperature: 'Temperature', precipitation: 'Precipitation' };

/** The legend's words, from place 0 to place 1. Warm and dry are the palette's orange end; cold and wet its blue. */
export const ENDS: Record<Measure, [string, string]> = { temperature: ['Warmer', 'Colder'], precipitation: ['Drier', 'Wetter'] };

/** An area as a series of one measure, placed by whichever comparison `cmp()` says when the scape asks, its years marked as `marked` says. */
export type AreaSeries = Series & { area: Area; measure: Measure; data: ClimateData; mean(a: number, b: number): number };

/** Running sums of a list, for a stretch's mean in constant time. */
const sumsOf = (v: readonly number[]): Float64Array => {
  const s = new Float64Array(v.length + 1);
  for (let i = 0; i < v.length; i++) s[i + 1] = s[i] + v[i];
  return s;
};

/** The share of `others` below `x`, ties counted half: 0 (below none) to 1 (above all). */
const share = (x: number, others: ArrayLike<number>): number => {
  let below = 0;
  for (let j = 0; j < others.length; j++) below += others[j] < x ? 1 : others[j] === x ? 0.5 : 0;
  return others.length ? below / others.length : 0.5;
};

const cache = new WeakMap<ClimateData, Record<Measure, Float64Array[]>>();
/** Every area's running sums of both measures (made once per data). */
function allSums(data: ClimateData): Record<Measure, Float64Array[]> {
  let c = cache.get(data);
  if (!c) cache.set(data, (c = { temperature: data.areas.map((a) => sumsOf(a.temperature)), precipitation: data.areas.map((a) => sumsOf(a.precipitation)) }));
  return c;
}

export function areaSeries(data: ClimateData, index: number, measure: Measure, cmp: () => Comparison, marked: Marked = 'records'): AreaSeries {
  const area = data.areas[index];
  const sums = allSums(data)[measure];
  const own = sums[index];
  const n = data.last - data.first + 1;
  const states = data.areas.flatMap((a, j) => (a.kind === 'state' && j !== index ? [sums[j]] : []));
  // each length's means in the area's own history, made when first asked
  const byLength: Float64Array[] = [];
  const meansOf = (k: number): Float64Array => {
    if (!byLength[k]) {
      const m = new Float64Array(n - k);
      for (let i = 0; i < n - k; i++) m[i] = (own[i + k + 1] - own[i]) / (k + 1);
      byLength[k] = m;
    }
    return byLength[k];
  };
  // the share below, turned so that place 1 is the palette's blue end: colder, or wetter
  const turn = (p: number) => (measure === 'temperature' ? 1 - p : p);
  return {
    area,
    measure,
    data,
    name: area.name,
    first: data.first,
    last: data.last,
    // the record years: the warmest or wettest a strong mark, the coldest or driest a plain one; or the ten highest
    marks:
      marked === 'ten'
        ? area[measure]
            .map((v, i) => [v, data.first + i])
            .sort((x, y) => y[0] - x[0])
            .slice(0, 10)
            .map(([, period]) => period)
        : [
            { period: data.first + area[measure].indexOf(Math.max(...area[measure])), strong: true },
            { period: data.first + area[measure].indexOf(Math.min(...area[measure])) },
          ],
    mean: (a, b) => (own[b - data.first + 1] - own[a - data.first]) / (b - a + 1),
    place(i, k) {
      const x = (own[i + k + 1] - own[i]) / (k + 1);
      if (cmp() === 'own') return turn(share(x, meansOf(k)));
      return turn(share(x, states.map((s) => (s[i + k + 1] - s[i]) / (k + 1))));
    },
  };
}

/** The labels for the scape: years, and rows in years. */
export const yearLabels = {
  period: (y: number) => String(y),
  row: (n: number, whole: boolean) => (n === 1 ? '1 year' : whole ? `all ${n} years` : `${n} years`),
  first: 'First year shown',
  last: 'Last year shown',
  range: 'Years shown',
  depth: 'Longest stretch shown',
  name: (s: Series) => `${s.name}: every stretch of its years`,
  kind: 'scape plot',
};

const pct = (p: number) => Math.round(100 * p);

/** A stretch's place in words, as this host writes it. */
export function placeWords(s: AreaSeries, a: number, b: number, cmp: Comparison): string {
  const p = s.place(a - s.first, b - a)!;
  const [low, high] = ENDS[s.measure];
  const word = (p < 0.5 ? low : high).toLowerCase();
  const by = p < 0.5 ? 1 - p : p;
  const len = b - a + 1;
  if (cmp === 'own') {
    if (len === s.last - s.first + 1) return 'The whole record';
    return `${word[0].toUpperCase()}${word.slice(1)} than ${pct(by)}% of its ${len === 1 ? 'years' : `${len}-year stretches`}`;
  }
  return `${word[0].toUpperCase()}${word.slice(1)} than ${pct(by)}% of the ${s.area.kind === 'state' ? 'other ' : ''}states`;
}

/** A stretch's mean, with its unit. */
export function meanWords(s: AreaSeries, a: number, b: number): string {
  const { unit } = s.data.elements[s.measure];
  const m = s.mean(a, b);
  return s.measure === 'temperature' ? `${m.toFixed(1)} ${unit}` : `${m.toFixed(1)} ${unit} a year`;
}
