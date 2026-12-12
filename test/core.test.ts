import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_PALETTES,
  COLOR_STEPS,
  DEFAULT_LOOK,
  MAX_CATEGORIES,
  NONE,
  STRENGTHS,
  categoryColors,
  categoryCss,
  categorySteps,
  cssFor,
  isCategorical,
  sameLook,
  stepsFor,
  cellCount,
  cellIndex,
  colorIndex,
  colorSteps,
  encodeSmall,
  gapOf,
  HEX_SLANT,
  hexagonAt,
  hexagonCorners,
  legendGradient,
  lookColors,
  lookCss,
  outlineOf,
  outlineUnder,
  PALETTES,
  rgbHex,
  scaleOf,
  smallAt,
  standing,
  type CategoryPalette,
  type CategorySeries,
  type Palette,
  type Series,
} from '../src/core.ts';
import { renderSvg } from '../src/svg.ts';

const series = (first: number, last: number, place: Series['place'], extra: Partial<Series> = {}): Series => ({ first, last, place, ...extra });

test('cells are stored row by row, every one once', () => {
  for (const n of [1, 2, 7, 150]) {
    const seen = new Set<number>();
    for (let k = 0; k < n; k++) for (let i = 0; i + k < n; i++) seen.add(cellIndex(n, i, k));
    assert.equal(seen.size, cellCount(n));
    assert.equal(Math.min(...seen), 0);
    assert.equal(Math.max(...seen), cellCount(n) - 1);
  }
  assert.equal(cellIndex(4, 0, 1), 4); // the second row starts after the four single periods
});

test('the line around a triangle, whole and cut at a depth', () => {
  // whole: diamonds a triangle; bricks down each side in steps, along the foot (as the scape drew them before outlineOf)
  assert.deepEqual(outlineOf('diamonds', 0, 10), [[0, 0], [20, 0], [10, 10]]);
  assert.deepEqual(outlineOf('bricks', 0, 3), [[0, 0], [6, 0], [6, 1], [5, 1], [5, 2], [4, 2], [4, 3], [2, 3], [2, 2], [1, 2], [1, 1], [0, 1]]);
  assert.deepEqual(outlineOf('diamonds', 0, 10, 10), outlineOf('diamonds', 0, 10));
  assert.deepEqual(outlineOf('bricks', 0, 10, 12), outlineOf('bricks', 0, 10));

  // diamonds cut at 3 of 10 periods: along the top, down the right side, a zigzag between rows 2 and 3, up the left side
  const d = outlineOf('diamonds', 0, 10, 3);
  assert.deepEqual(d.slice(0, 3), [[0, 0], [20, 0], [17, 3]]);
  assert.deepEqual(d.at(-1), [3, 3]);
  const zigzag = d.slice(2);
  assert.ok(zigzag.every(([, row]) => row === 2 || row === 3));
  // a tooth for each stretch of 3 periods, the lower corner of its diamond
  assert.equal(zigzag.filter(([, row]) => row === 3).length, 10 - 3 + 1);
  for (let i = 1; i < zigzag.length; i++) assert.equal(Math.abs(zigzag[i][0] - zigzag[i - 1][0]), 1); // each step a diamond's side

  // the rest of the line under the cut, from the zigzag's right end to the foot and up to its left end
  assert.deepEqual(outlineUnder('diamonds', 0, 10, 3), [[17, 3], [10, 10], [3, 3]]);
  assert.deepEqual(outlineUnder('diamonds', 0, 10, 10), []);

  // bricks cut at 3: the foot of the third row
  assert.deepEqual(outlineOf('bricks', 0, 10, 3), [[0, 0], [20, 0], [20, 1], [19, 1], [19, 2], [18, 2], [18, 3], [2, 3], [2, 2], [1, 2], [1, 1], [0, 1]]);

  // under bricks cut at 7 of 9: down the right side's steps from the cut, along the foot, up the left side's
  assert.deepEqual(outlineUnder('bricks', 0, 9, 7), [[12, 7], [11, 7], [11, 8], [10, 8], [10, 9], [8, 9], [8, 8], [7, 8], [7, 7], [6, 7]]);

  // while the camera or the cut moves (fractions), every point inside the triangle (bricks: their
  // steps stand out of its sides by up to a row) and above the cut
  for (const shape of ['diamonds', 'bricks', 'hexagons'] as const) {
    const out = shape === 'diamonds' ? 0 : 1;
    for (const [a, b, depth] of [[0.5, 10.2, 3], [3.25, 40.75, 12.6], [0, 5, 1], [7, 8.5, 1]]) {
      const points = outlineOf(shape, a, b, depth);
      for (const [key, row] of points) {
        assert.ok(row >= 0 && row <= depth + 1e-9, `${shape} ${a}-${b} at ${depth}: row ${row}`);
        assert.ok(key - 2 * a >= row - out - 1e-9 && 2 * b - key >= row - out - 1e-9, `${shape} ${a}-${b} at ${depth}: [${key}, ${row}] outside`);
      }
    }
  }
});

test('small numbers pack and unpack', () => {
  const values = [0, 1, 47, 78, 79, 101, 500, 999];
  const s = encodeSmall(values);
  assert.equal(s.length, values.length);
  assert.deepEqual(values.map((_, i) => smallAt(s, i)), values);
  assert.throws(() => encodeSmall([1000]));
});

test('places become points on the scale', () => {
  assert.equal(scaleOf('linear', 0), -1);
  assert.equal(scaleOf('linear', 1), 1);
  assert.equal(scaleOf('linear', 0.5), 0);
  // eleven steps: the ends the top and bottom 5%, the middle the middle tenth
  assert.equal(scaleOf('eleven', 0.96), 1);
  assert.equal(scaleOf('eleven', 0.94), 0.8);
  assert.equal(scaleOf('eleven', 0.54), 0);
  assert.equal(scaleOf('eleven', 0.55), 0.2); // an edge goes outward
  assert.equal(scaleOf('eleven', 0.45), -0.2);
  assert.equal(standing(1, 10), 1);
  assert.equal(standing(10, 10), 0);
  assert.equal(standing(1, 1), 0.5);
});

test('a palette has its eleven colours a tenth apart', () => {
  const c = lookColors({ palette: 'red-white-blue' }, 'light', COLOR_STEPS).map(rgbHex);
  assert.equal(c.length, COLOR_STEPS);
  assert.equal(c[0], '#67001f');
  assert.equal(c[30], '#f7f7f7');
  assert.equal(c[60], '#053061');
  assert.equal(c[colorIndex(0.2)], '#d1e5f0');
  const css = lookCss({ palette: 'red-white-blue', scale: 'linear', shape: 'diamonds' }, 'light');
  assert.equal(css.length, COLOR_STEPS + 1);
  assert.equal(css[COLOR_STEPS], '#000000'); // the gap
  assert.match(legendGradient({ palette: 'black-white-gold', scale: 'eleven', shape: 'bricks' }, 'dark'), /^linear-gradient\(90deg, #/);
});

test('a palette of the host\'s own', () => {
  const mine = { light: { mid: '#ffffff', good: ['#00ff00'], bad: ['#ff0000'] }, dark: { mid: '#000000', good: ['#00ff00'], bad: ['#ff0000'] }, gap: '#0000ff' };
  const c = lookColors({ palette: mine }, 'light', 3).map(rgbHex);
  assert.deepEqual(c, ['#ff0000', '#ffffff', '#00ff00']);
});

test('the palettes for both pages: a middle near the page, strong ends told apart in grey, a hole that stands off', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const pages = { light: '#ffffff', dark: '#14171b' };
  for (const name of ['orange-grey-blue', 'red-blue', 'black-white-gold'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      const p: Palette = PALETTES[name];
      const { mid, good, bad } = p[theme];
      const [last, first] = [bad.at(-1)!, good.at(-1)!];
      const at = `${name}, ${theme}`;
      assert.ok(contrast(mid, pages[theme]) < 1.3, `${at}: the middle is nearly the page`);
      for (const end of [last, first]) assert.ok(contrast(end, pages[theme]) > 3, `${at}: ${end} stands out`);
      assert.ok(contrast(last, first) > 1.5, `${at}: the ends differ in lightness`);
      assert.ok(contrast(gapOf(p, theme), pages[theme]) > 10, `${at}: the hole stands off the page`);
      // each arm runs one way, away from the page
      for (const arm of [good, bad]) {
        const away = [mid, ...arm].map((c) => contrast(c, pages[theme]));
        if (theme === 'light') assert.deepEqual(away, [...away].sort((x, y) => x - y), `${at}: an arm`);
        else assert.deepEqual([mid, ...arm].map(lum), [mid, ...arm].map(lum).sort((x, y) => x - y), `${at}: an arm`);
      }
    }
  }
  // the two of one set of colours are as they were, and red-blue is made of them
  assert.equal(PALETTES['red-white-blue'].light, PALETTES['red-white-blue'].dark);
  assert.equal(PALETTES['red-black-blue'].light, PALETTES['red-black-blue'].dark);
  assert.deepEqual(PALETTES['red-blue'].light, { ...PALETTES['red-white-blue'].light, good: ['#d1e5f0', '#92c5de', '#4393c3', '#2166ac'] });
  assert.deepEqual(PALETTES['red-blue'].dark, { ...PALETTES['red-black-blue'].dark, bad: ['#56231f', '#8c342e', '#c14b43', '#f06c61'] });
  // an arm of four: its ends at the scale's, the eleven steps blends between
  const c = lookColors({ palette: 'red-blue' }, 'light').map(rgbHex);
  assert.equal(c[0], '#67001f');
  assert.equal(c[30], '#f7f7f7');
  assert.equal(c[60], '#2166ac');
});

test('a hole of its own for each page, or one for both', () => {
  const each = { light: '#000000', dark: '#ffffff' };
  const both = PALETTES['red-white-blue'];
  const paged: Palette = { light: both.light, dark: PALETTES['red-black-blue'].dark, gap: each };
  assert.equal(gapOf(paged, 'light'), '#000000');
  assert.equal(gapOf(paged, 'dark'), '#ffffff');
  for (const theme of ['light', 'dark'] as const) {
    assert.equal(gapOf(both, theme), both.gap);
    const css = lookCss({ ...DEFAULT_LOOK, palette: paged }, theme);
    assert.equal(css.length, COLOR_STEPS + 1);
    assert.equal(css[COLOR_STEPS], each[theme]);
  }
  // the same hole written both ways is the same picture, byte for byte
  const s = series(1990, 1999, (i, k) => (i === 4 && k < 3 ? null : ((i * 7 + k * 3) % 10) / 9));
  for (const colors of ['auto', 'light', 'dark'] as const) {
    const twice = { ...both, gap: { light: both.gap, dark: both.gap } };
    assert.equal(renderSvg(s, { colors, look: { ...DEFAULT_LOOK, palette: twice } }), renderSvg(s, { colors, look: { ...DEFAULT_LOOK, palette: 'red-white-blue' } }));
  }
  // an SVG: each page's hole as its fill, and with 'auto' the dark page's in the dark page's rule (the
  // hole's class is the last, b31), even where nothing but the hole differs between the pages
  const look = { ...DEFAULT_LOOK, palette: { ...both, gap: { light: '#123456', dark: '#abcdef' } } };
  assert.match(renderSvg(s, { colors: 'light', look }), /fill="#123456"/);
  assert.match(renderSvg(s, { colors: 'dark', look }), /fill="#abcdef"/);
  assert.doesNotMatch(renderSvg(s, { colors: 'dark', look }), /#123456/);
  const [light, dark] = renderSvg(s, { colors: 'auto', look }).match(/<style>(.*)<\/style>/)![1].split('@media (prefers-color-scheme:dark)');
  assert.match(light, /\.b31\{fill:#123456\}/);
  assert.match(dark, /\.b31\{fill:#abcdef\}/);
  assert.doesNotMatch(dark, /#123456/);
});

test('colour steps: every cell asked once, none where no place', () => {
  const asked: string[] = [];
  const s = series(2000, 2003, (i, k) => {
    asked.push(`${i},${k}`);
    return i === 1 && k === 0 ? null : (i + k) / 6;
  });
  const t = colorSteps(s, 'linear');
  assert.equal(t.length, 10);
  assert.equal(new Set(asked).size, 10);
  assert.equal(t[cellIndex(4, 1, 0)], NONE);
  assert.equal(t[cellIndex(4, 0, 0)], 0);
  assert.equal(t[cellIndex(4, 0, 3)], 30);
  // places out of range are kept to 0..1, NaN is none
  const u = colorSteps(series(1, 2, (i) => (i ? NaN : 7)), 'linear');
  assert.deepEqual([...u], [60, NONE, 60]);
});

test('an SVG: title, colours, the line, and themes', () => {
  const s = series(1990, 1997, (i, k) => ((i * 7 + k * 3) % 10) / 9);
  const svg = renderSvg(s, { title: 'A & B <c>' });
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="-1 -1 82 66"/);
  assert.match(svg, /<title>A &amp; B &lt;c><\/title>/);
  // orange-grey-blue (the default) has colours of its own for a dark page; the line too
  assert.match(svg, /@media \(prefers-color-scheme:dark\)\{\.b\d+\{fill:#[0-9a-f]{6}\}.*\.e\{stroke:#4a4a4a\}\}/);
  // a palette the same on both pages needs only the line's rule; the line's colours are a setting
  const rwb = renderSvg(s, { look: { palette: 'red-white-blue', scale: 'linear', shape: 'diamonds' }, edge: { light: '#aaaaaa', dark: '#222222' } });
  assert.match(rwb, /\.e\{fill:none;stroke:#aaaaaa;stroke-width:1px\}@media \(prefers-color-scheme:dark\)\{\.e\{stroke:#222222\}\}/);
  // the aspect is a setting: square cells make a triangle as tall as it is wide
  assert.match(renderSvg(s, { aspect: 1, outline: false }), /viewBox="0 0 80 80"/);
  assert.match(svg, /clip-path="url\(#c\)"/);
  const fixed = renderSvg(s, { colors: 'dark', outline: false, look: { palette: 'black-white-gold', scale: 'eleven', shape: 'bricks' } });
  assert.doesNotMatch(fixed, /@media|class="e"|clipPath/);
  assert.match(fixed, /viewBox="0 0 80 64"/);
});

test('an SVG safe to inline: fixed colours on the shapes, auto ones under the id', () => {
  const s = series(1990, 1997, (i, k) => ((i * 7 + k * 3) % 10) / 9, { marks: [1992] });
  const look = { palette: 'red-white-blue', scale: 'linear', shape: 'diamonds' } as const;
  // fixed colours: no <style> at all, no classes; every cell and the line coloured by its own attributes
  const fixed = renderSvg(s, { colors: 'light', look, id: 'a', edge: { light: '#123456' } });
  assert.doesNotMatch(fixed, /<style|class=/);
  const fills = [...fixed.matchAll(/<path fill="(#[0-9a-f]{6}|none)"/g)].map((m) => m[1]);
  assert.ok(fills.length > 3 && fills.at(-1) === 'none');
  assert.match(fixed, /<path fill="none" stroke="#123456" stroke-width="1" d="M0 0H80L40 64Z" vector-effect="non-scaling-stroke"/);
  // the same cells and colours as through the classes: only where the colour is written differs
  const classed = renderSvg(s, { colors: 'auto', look, outline: false });
  const byClass = new Map([...classed.matchAll(/\.b(\d+)\{fill:(#[0-9a-f]{6})\}/g)].slice(0, 99).map((m) => [m[1], m[2]]));
  const viaClass = [...classed.matchAll(/<path class="b(\d+)" d="([^"]+)"/g)].map((m) => `${byClass.get(m[1])} ${m[2]}`);
  const viaFill = [...renderSvg(s, { colors: 'light', look, outline: false }).matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(viaFill, viaClass);
  // 'auto' with an id: every rule, the dark page's too, reaches only the picture's own classes
  const auto = renderSvg(s, { id: 'two', look: { palette: 'orange-grey-blue', scale: 'linear', shape: 'diamonds' } });
  const css = auto.match(/<style>(.*)<\/style>/)![1];
  const selectors = css.replace(/@media[^{]*\{/, '').match(/[^{}]+(?=\{)/g)!;
  assert.ok(selectors.length > 4);
  for (const sel of selectors) assert.match(sel, /^\.two-(b\d+|e)$/);
  assert.match(css, /@media \(prefers-color-scheme:dark\)\{\.two-b\d+\{fill:/);
  for (const m of auto.matchAll(/class="([^"]+)"/g)) assert.match(m[1], /^two-(b\d+|e)$/);
  assert.match(auto, /<clipPath id="two-c">/);
  // no id: the classes as before, for a picture used as a file
  assert.match(renderSvg(s), /<path class="b\d+" d=/);
  assert.match(renderSvg(s), /^<svg [^>]*shape-rendering="crispEdges">/);
  assert.doesNotMatch(renderSvg(s, { crisp: false }), /^<svg [^>]*shape-rendering/);
  assert.throws(() => renderSvg(s, { id: '2014' }), /must be a letter/);
  assert.throws(() => renderSvg(s, { id: 'a"b' }), /must be a letter/);
});

test('an SVG of some periods, with ticks and its own ids', () => {
  const s = series(1931, 2014, () => 0.5);
  const svg = renderSvg(s, { range: { from: 1933, to: 2014 }, ticks: { every: 10 }, id: 'temps', title: 'Temperatures' });
  // 82 periods: 820 by 656, under a band of 28 for the ticks, and the line's room around
  assert.match(svg, /viewBox="-5\.47 -5\.47 830\.94 694\.94" role="img" aria-labelledby="temps-title"/);
  assert.match(svg, /<title id="temps-title">Temperatures<\/title>/);
  assert.doesNotMatch(renderSvg(s, { id: 'x' }), /aria-labelledby/); // no title, nothing to point at
  assert.equal((svg.match(/<text /g) ?? []).length, 8); // 1940 .. 2010
  assert.match(svg, /<clipPath id="temps-c">/);
  assert.throws(() => renderSvg(s, { range: { from: 1920, to: 1950 } }));
});

test('an SVG described: <desc> after the title, named by aria-describedby with an id', () => {
  const s = series(1990, 1997, (i, k) => ((i * 7 + k * 3) % 10) / 9);
  const words = 'Good years & bad: <best> 1992 to 1995.';
  const svg = renderSvg(s, { id: 'rain', title: 'Rainfall', desc: words });
  assert.match(svg, /^<svg [^>]*role="img" aria-labelledby="rain-title" aria-describedby="rain-desc"[ >]/);
  assert.match(svg, /<title id="rain-title">Rainfall<\/title><desc id="rain-desc">Good years &amp; bad: &lt;best> 1992 to 1995\.<\/desc>/);
  // without an id, the <desc> alone (a picture used as a file or an <img>)
  const file = renderSvg(s, { title: 'Rainfall', desc: 'Words.' });
  assert.match(file, /<title>Rainfall<\/title><desc>Words\.<\/desc>/);
  assert.doesNotMatch(file, /aria-describedby|role=/);
  // a description with no title: still an image, described
  assert.match(renderSvg(s, { id: 'g', desc: 'Words.' }), /^<svg [^>]*role="img" aria-describedby="g-desc"[ >]/);
  // no desc: the same bytes as before it was an option
  assert.equal(renderSvg(s, { id: 'rain', title: 'Rainfall', desc: undefined }), renderSvg(s, { id: 'rain', title: 'Rainfall' }));
  assert.doesNotMatch(renderSvg(s, { id: 'rain', title: 'Rainfall' }), /<desc|aria-describedby/);
});

const cats = (first: number, last: number, category: CategorySeries['category'], strength?: CategorySeries['strength']): CategorySeries =>
  strength ? { first, last, category, strength } : { first, last, category };

test('a category series is told from a place series', () => {
  assert.equal(isCategorical(cats(1, 3, () => 0)), true);
  assert.equal(isCategorical(series(1, 3, () => 0.5)), false);
});

test('category bytes: its slot by STRENGTHS plus its strength; any other past the colours; none where none', () => {
  const asked: string[] = [];
  const s = cats(
    1,
    4,
    (i, k) => {
      asked.push(`${i},${k}`);
      return i === 1 && k === 0 ? null : i === 2 && k === 0 ? -1 : (i + k) * 3;
    },
    (i, k) => (k === 1 ? null : i === 0 && k === 2 ? 7 : i / 4),
  );
  const t = categorySteps(s, 8);
  assert.equal(new Set(asked).size, 10); // every cell asked once
  assert.equal(t[cellIndex(4, 1, 0)], NONE); // null
  assert.equal(t[cellIndex(4, 2, 0)], NONE); // not a category
  assert.equal(t[cellIndex(4, 0, 0)], 0 * STRENGTHS + 0); // category 0 at strength 0: the ground
  assert.equal(t[cellIndex(4, 0, 1)], 3 * STRENGTHS + STRENGTHS - 1); // strength null: full
  assert.equal(t[cellIndex(4, 0, 2)], 6 * STRENGTHS + STRENGTHS - 1); // strength kept to 1
  assert.equal(t[cellIndex(4, 1, 2)], 8 * STRENGTHS + Math.round(0.25 * (STRENGTHS - 1))); // category 9: any other (slot 8)
  assert.equal(t[cellIndex(4, 3, 0)], 8 * STRENGTHS + Math.round(0.75 * (STRENGTHS - 1))); // category 9 again
  // no strength at all: every category full
  assert.deepEqual([...categorySteps(cats(1, 2, (i) => i), 8)], [STRENGTHS - 1, STRENGTHS + STRENGTHS - 1, STRENGTHS - 1]);
  // the bytes a renderer asks for, by kind
  assert.deepEqual([...stepsFor(s, DEFAULT_LOOK)], [...t]);
  assert.deepEqual([...stepsFor(series(1, 2, () => 1), DEFAULT_LOOK)], [...colorSteps(series(1, 2, () => 1), 'linear')]);
});

test('category colours: full at strength 1, the ground at 0, the gap last', () => {
  const eight = CATEGORY_PALETTES.eight;
  for (const theme of ['light', 'dark'] as const) {
    const full = categoryColors(DEFAULT_LOOK, theme);
    assert.deepEqual(full.colors, [...eight[theme].colors]);
    assert.equal(full.other, eight[theme].other);
    assert.equal(full.gap, gapOf(eight, theme));
    const none = categoryColors(DEFAULT_LOOK, theme, 0);
    for (const c of [...none.colors, none.other]) assert.equal(c, eight[theme].ground);
    // the CSS for the bytes: each slot's strengths, the gap last
    const css = categoryCss(DEFAULT_LOOK, theme);
    assert.equal(css.length, (eight[theme].colors.length + 1) * STRENGTHS + 1);
    assert.equal(css[css.length - 1], gapOf(eight, theme));
    assert.deepEqual(cssFor(cats(1, 1, () => 0), DEFAULT_LOOK, theme), css);
    assert.deepEqual(cssFor(series(1, 1, () => 0), DEFAULT_LOOK, theme), lookCss(DEFAULT_LOOK, theme));
  }
  // a palette of the host's own, and one too large
  const two: CategoryPalette = { light: { colors: ['#112233', '#445566'], other: '#777777', ground: '#eeeeee' }, dark: { colors: ['#112233', '#445566'], other: '#777777', ground: '#222222' }, gap: '#ff0000' };
  assert.deepEqual(categoryColors({ categories: two }, 'light').colors, ['#112233', '#445566']);
  assert.equal(categoryCss({ categories: two }, 'dark').length, 3 * STRENGTHS + 1);
  const many = Array.from({ length: MAX_CATEGORIES + 1 }, (_, i) => rgbHex([i * 10, 0, 0]));
  assert.throws(() => categoryCss({ categories: { light: { colors: many, other: '#777777', ground: '#eeeeee' }, dark: { colors: many, other: '#777777', ground: '#222222' }, gap: '#000000' } }, 'light'));
});

test('categories: a hole of its own for each page', () => {
  const gap = { light: '#123456', dark: '#abcdef' };
  const look = { ...DEFAULT_LOOK, categories: { ...CATEGORY_PALETTES.eight, gap } };
  const s = cats(1, 4, (i, k) => (i === 1 && k === 0 ? null : (i + k) % 3));
  for (const theme of ['light', 'dark'] as const) {
    assert.equal(categoryColors(look, theme).gap, gap[theme]);
    assert.equal(categoryCss(look, theme).at(-1), gap[theme]);
    assert.ok(renderSvg(s, { look, colors: theme }).includes(`fill="${gap[theme]}"`));
  }
  const dark = renderSvg(s, { look, colors: 'auto' }).split('@media (prefers-color-scheme:dark)')[1];
  assert.match(dark, /\{fill:#abcdef\}/);
});

test('looks compare their categories and lines', () => {
  assert.equal(sameLook(DEFAULT_LOOK, { ...DEFAULT_LOOK, categories: 'eight' }), true); // the default named
  assert.equal(sameLook(DEFAULT_LOOK, { ...DEFAULT_LOOK, lines: false }), true);
  assert.equal(sameLook(DEFAULT_LOOK, { ...DEFAULT_LOOK, lines: true }), false);
  assert.equal(sameLook({ ...DEFAULT_LOOK, lines: [0.25, 0.75] }, { ...DEFAULT_LOOK, lines: [0.25, 0.75] }), true); // by value
  assert.equal(sameLook({ ...DEFAULT_LOOK, lines: [0.25, 0.75] }, { ...DEFAULT_LOOK, lines: [0.25] }), false);
  assert.equal(sameLook(DEFAULT_LOOK, { ...DEFAULT_LOOK, categories: { ...CATEGORY_PALETTES.eight } }), false);
});

test('an SVG of categories, with and without lines', () => {
  const s = cats(1, 6, (i) => (i < 3 ? 0 : 1));
  const plain = renderSvg(s, { colors: 'light' });
  assert.match(plain, /fill="#257de0"/); // the eight's first, full
  assert.match(plain, /fill="#f47230"/); // and its second
  assert.doesNotMatch(plain, /stroke-linecap/); // no lines unless the look asks
  const lined = renderSvg(s, { colors: 'light', look: { ...DEFAULT_LOOK, lines: true }, linesColor: { light: '#abcdef' }, linesWidth: 2 });
  const path = lined.match(/<path fill="none" stroke="#abcdef" style="stroke-width:2px;stroke-linecap:round;stroke-linejoin:round" d="([^"]+)"/);
  assert.ok(path, 'one path of lines');
  assert.equal((path![1].match(/M/g) ?? []).length, 1); // one run: where the first period is 3, rows 1 to 3
  assert.equal(path![1], 'M30 0L35 8L40 16L45 24');
  // 'auto' colours: a class, light and dark, under the id
  const auto = renderSvg(s, { id: 'k', look: { ...DEFAULT_LOOK, lines: true } });
  assert.match(auto, /\.k-l\{fill:none;stroke:#ffffff;stroke-width:1px;stroke-linecap:round;stroke-linejoin:round\}/);
  assert.match(auto, /@media \(prefers-color-scheme:dark\)\{[^}]*\}*.*\.k-l\{stroke:#1e1e1e\}\}/);
  assert.match(auto, /<path class="k-l" d="M/);
  // a place series' lines at the middle; none for a place series without lines (its bytes as before)
  const p = series(1, 4, (i) => (i < 2 ? 0.2 : 0.8));
  assert.match(renderSvg(p, { colors: 'light', look: { ...DEFAULT_LOOK, lines: true } }), /stroke-linecap/);
  assert.equal(renderSvg(p, { colors: 'light', look: { ...DEFAULT_LOOK, lines: false } }), renderSvg(p, { colors: 'light' }));
});

/** Twice a polygon's area, by the shoelace (positive clockwise on the screen, where rows go down). */
const area2 = (pts: readonly (readonly [number, number])[]) =>
  pts.reduce((sum, [x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    return sum + (x * y2 - x2 * y);
  }, 0);

/** Whether a point is inside a convex polygon given clockwise on the screen (rows down). */
const insideConvex = (pts: readonly (readonly [number, number])[], [px, py]: [number, number]) =>
  pts.every(([x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    return (x2 - x) * (py - y) - (y2 - y) * (px - x) > 0;
  });

test('hexagons: their corners, and every point in the one whose corners hold it', () => {
  const T = HEX_SLANT;
  assert.deepEqual(hexagonCorners(3, 2), [[9, 2 - T], [10, 2], [10, 3 - T], [9, 3], [8, 3 - T], [8, 2]]);
  // a hexagon is a period wide and a row high, as a brick is (in [key, row]: 2 half-periods by 1)
  assert.ok(Math.abs(area2(hexagonCorners(0, 0)) / 2 - 2) < 1e-12);
  // neighbours share corners exactly, as the same numbers: the one a period longer under its lower left side
  const [, , , bottom, ll] = hexagonCorners(5, 4);
  const below = hexagonCorners(4, 5);
  assert.deepEqual(below[0], ll);
  assert.deepEqual(below[1], bottom);
  // every point lands in the hexagon whose corners hold it (rows past the top: none)
  let seed = 11;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 20000; i++) {
    const u = rnd() * 30 - 5;
    const r = rnd() * 20 - 0.5;
    const c = hexagonAt(u, r);
    if (r < 0) {
      assert.equal(c, null);
      continue;
    }
    assert.ok(c);
    const pts = hexagonCorners(c.y, c.k);
    const at: [number, number] = [2 * u, r];
    // (a point a hair from a side may round either way: only those clear of every side are checked)
    const clear = pts.every(([x, y], j) => {
      const [x2, y2] = pts[(j + 1) % 6];
      return Math.abs((x2 - x) * (at[1] - y) - (y2 - y) * (at[0] - x)) / Math.hypot(x2 - x, y2 - y) > 1e-9;
    });
    if (clear) assert.ok(insideConvex(pts, at), `${u}, ${r}: ${c.y}, ${c.k}`);
  }
});

test('hexagons: the line around them holds exactly their cells, whole and cut', () => {
  const T = HEX_SLANT;
  // each a period by a row; the top row's tops cut off (a triangle T high, a period wide)
  for (const [n, depth] of [[1, Infinity], [2, Infinity], [7, Infinity], [10, 3], [9, 7], [12, 1]]) {
    const rows = Math.min(n, depth);
    const cells = (rows * (2 * n - rows + 1)) / 2;
    const points = outlineOf('hexagons', 0, n, depth);
    assert.ok(Math.abs(area2(points) / 2 - (2 * cells - n * T)) < 1e-9, `${n} at ${depth}`);
    // the line under the cut joins the band's to make the whole
    if (depth < n) {
      const under = outlineUnder('hexagons', 0, n, depth);
      assert.deepEqual(under[0], points[2 + 2 * (rows - 1)]);
      assert.deepEqual(under[under.length - 1], [rows - 1, rows - T]);
    }
  }
  // whole: down the right in a sawtooth, to the point, and up the left
  assert.deepEqual(outlineOf('hexagons', 0, 2), [[0, 0], [4, 0], [4, 1 - T], [3, 1], [3, 2 - T], [2, 2], [1, 2 - T], [1, 1], [0, 1 - T]]);
});

test('an SVG in hexagons: one shape a run of a colour, the line around them, the top cut off', () => {
  const svg = renderSvg(series(2000, 2009, (i, k) => ((i + k) % 3) / 2), { look: { ...DEFAULT_LOOK, shape: 'hexagons', lines: [0.25, 0.75] }, colors: 'light' });
  assert.match(svg, /<clipPath id="c"><rect width="100" height="80"\/><\/clipPath><g clip-path="url\(#c\)">/);
  // a run is its upper corners and tops, its last upright side, its bottoms and lower corners: 4 points a hexagon and 2
  const runs = [...svg.matchAll(/M[^z]*z/g)].map((m) => m[0]);
  assert.ok(runs.length > 0);
  for (const r of runs) assert.equal((r.match(/[ML]/g)!.length - 2) % 4, 0, r);
  // the line around them: its first corners the top edge's, then the right side's upright, a third of a row up from its bottom
  assert.match(svg, /d="M0 0L100 0L100 5\.3333L95 8L95 13\.3333/);
  // the lines, and no hexagon past the top edge's ends
  assert.match(svg, /stroke-linecap:round/);
});
