# Changelog

Versions below 1.0 may change the API in a minor version. Each release's own notes, made from the
pull requests merged since the last, are on GitHub (`PUBLISHING.md`).

## 0.6.0 (2026-12-12)

**Marks in a host's own shape, standing on the triangle's top edge, that come up near the period pointed
at** (README, "Marks"; why, `docs/decisions.md`, "Marks"). A host that sets nothing has its dots, pixel
for pixel as before.

- **A new option, `marks`**: `{ shape, on, least, most, grown, near }`.
  - `shape`: path data in a box, filled, stroked or both (`MarkShape`). It takes the dot's place on the
    triangle and the timeline.
  - `on: 'edge'`: the marks stand on the triangle's top edge, over their periods, where a shape can be
    read however narrow the cells are. They come up around the period pointed at (by mouse, finger, keys
    or on the timeline) and move aside for one another.
  - The rest are sizes, in CSS pixels, with defaults in `MARKS`.
- **`motion.marks`**: about how long they take to come up (120 ms). It is optional in the `Motion` type.
- **New CSS properties**: `--elnascape-mark-stroke-width` (a shape's rim) and `--elnascape-mark-line` (the
  line from a mark moved aside to its period). For a shape, `--elnascape-mark-fill` is the ink by default
  and `--elnascape-mark-stroke` the surface, the other way about from the dot's.
- **The `tip` event** keeps a tip off marks that have come up: its point is at the edge where the pointer is
  over it, `around` takes them in, and `above` (new) is how high they are. Without marks on the edge it is
  as before.
- **`createTip(words, { mark })`**: a shape in the place of the dot before each of `lines`.
- **`bandAbove(funnel, marks)`**, in `./core`: the band over the triangle before the scape is made. Without
  the funnel, marks on the edge make it 35 pixels, where it was 20.
- `checks/marks.js` checks it in a browser.

## 0.5.0 (2026-12-12)

Palettes made for the page they are on (README, "The palettes"; why, `docs/decisions.md`, "Colours").
**A host that uses the default palette, `black-white-gold` or categories sees its pictures change.**

- **`red-blue`**, a new palette for both pages: on a light page `red-white-blue` without its navy, on a
  dark one `red-black-blue` without its palest red. Those two are unchanged.
- **The default, `orange-grey-blue`, is redrawn**, on both pages. Its two ends are further apart and
  differ in lightness, its orange stays orange (no brown on a light page, no peach on a dark one), and its
  middle is quieter.
- **`black-white-gold` has a dark form**: on a dark page it runs from mid grey through near-black to a
  bright gold, where it had a white middle. A light page is unchanged.
- **Holes are white on a dark page**, in `orange-grey-blue`, `black-white-gold`, `red-blue` and the
  categories' `'eight'`. They were black, or dark blue, and nearly vanished there.
  - `PALETTES[name].gap` and `CATEGORY_PALETTES.eight.gap` are `{ light, dark }` in those. A host that
    reads one as a string (a legend's key, say) reads it with `gapOf(palette, theme)`.
- The categories' colours, and the grey a weak lead pales to, are unchanged.
- To keep a picture as it was, pass 0.4.0's colours as a palette of your own.

## 0.4.0 (2026-12-12)

- **A hole may have a colour for each page.** `gap`, the colour of a stretch with no place (or no
  category), takes `{ light, dark }` as well as one colour, in a `Palette` and in a `CategoryPalette`.
  A hole that stands out on a light page can vanish on a dark one: black is 21 to 1 against white, and
  1.2 to 1 against a near-black page. The live scape, thumbnails and the SVG draw the page's, and the
  SVG's `'auto'` colours put the dark page's in its dark rule (README, "A palette of your own").
  - `gapOf(palette, theme)`, in `./core`, gives a page's hole, for a legend's key. `categoryColors`
    gives its page's.
  - One colour still means the same hole on both pages, and draws as before. The package's own
    palettes are unchanged.
  - For TypeScript: `paletteOf(look).gap` and `categoriesOf(look).gap` are no longer always a string
    (`Gap`); read them through `gapOf`. `PALETTES[name].gap` is a string as before.
- **Lines run where the colours change.** A place exactly on one of `look.lines`' levels under the
  middle fell on the wrong side of the line: with the scale `eleven` and lines at its steps' edges, it
  took the outer step's colour and the inner step's side. It now goes outward, as its colour does and
  as places over the middle already did. Lines at the middle (`lines: true`), over it, and between
  categories are as before.

## 0.3.0 (2026-12-12)

- **However few periods are chosen, they can be slid along the timeline.** Under about 35 pixels, the
  handles used to take every pixel of them, and they could only be resized. The handles now keep at
  least `handleGap` between them (a new option; `HANDLE_GAP`, 24 CSS pixels), standing either side of
  a narrower run, and between them always slides it. What is chosen shows clear of the shades, at
  least 2 pixels of it, where the handles used to cover it (README, "The timeline").
- **The dates over the timeline drag what they name**: each its end, and written as one, the periods
  chosen. `pointer-events: none` on `.elnascape-tag` leaves them as words.
- **The band between the handles has keys**: arrows, Page Up and Down, Home and End slide the periods
  chosen. It is a third slider for screen readers, named by a new label, `labels.range` ("Periods
  shown" unless a host says its own), and a stop for Tab unless every period is chosen.
- An end dragged starts from where it is, wherever its handle was taken hold of, with no jump.
- While something on the timeline is dragged, the cursor says which: `is-sliding` and `is-sizing` on
  `.elnascape-timeline`.
- `checks/slide.js` checks all of it in a browser.

## 0.2.1 (2026-12-11)

A fix.

- **A mouse no longer points through what lies over the scape.** With a host's panel, menu or dialog
  open over the triangle, or a bar stuck to the top of the window over it, the mouse on it pointed at
  the stretches underneath: their tips came up over the panel, and the ring moved under it. The scape
  now points at nothing there, and a tip that was up goes as the mouse moves onto it (README,
  "Pointing"). Where nothing lies over the scape, the edges reach as before.
- The scape tells what lies over it by itself, and a host sets nothing. Two things a host may notice:
  - a control of its own inside the stage (in a corner the triangle leaves empty) no longer points
    at the triangle's edge from within the reach;
  - an element it lays over the triangle that should let the pointer through needs
    `pointer-events: none`.
- A mouse at rest points again after a change of series or periods only if nothing has come over the
  scape under it meanwhile.
- `checks/covered.js` checks all of it in a browser.

## 0.2.0 (2026-12-11)

- **Hexagons**, a third shape (`look.shape: 'hexagons'`): laid out as bricks, with slanted tops and
  bottoms as diamonds have, a third of a row each (`HEX_SLANT`). Every stretch shares a side with all
  six of its neighbours, and lines between stretches that differ run three ways. Everything the other
  shapes do, hexagons do: the live scape, thumbnails, the SVG, pointing and holding, the depth's cut
  and handle, lines, and drawing by the pixel under 4 CSS pixels a cell (`PIXEL_CELLS.hexagons`), as bricks are.
- `./core` has `HEX_SLANT`, `hexagonCorners(y, k)` (a stretch's hexagon, as points [key, row]) and
  `hexagonAt(u, r)` (the stretch of a point).
- `Shape` and `SHAPES` take `'hexagons'`; `PixelCells` takes a width for it. Code that switches on
  every `Shape` meets a new case.

## 0.1.1 (2026-12-11)

The code is unchanged.

- Licensed MIT (`LICENSE`).
- ColorBrewer's notice ships in the package (`NOTICE`): the palettes `red-white-blue` and
  `black-white-gold`'s grey arm are its RdBu and RdGy, under the Apache License 2.0.
- Public on npm: `npm install @elnahal/elnascape`, with no token.

## 0.1.0 (2026-12-11)

The first version under this name. Its API is that of the package before it, below.

- `createScape`: a timeline above a triangle of every stretch, zoomed by the timeline, with pointing
  that holds to the triangle's edges, keys, touch, a depth to cut the rows at, row labels the host
  chooses, and the package's own tooltip (`createTip`).
- `createThumbnails` and `drawScape`: small scapes drawn lazily.
- `renderSvg` (`./svg`): the picture at build time, in Node, safe to put inline in a page.
- `./core`: the pure parts, safe in Node: geometry, palettes, colours, legends.
- Two kinds of series: `Series` (a place for each stretch) and `CategorySeries` (a category for each
  stretch, paler where it leads by little), with lines between stretches that differ.
- Long series drawn by the pixel once cells are narrow (`pixelCells`).
- Every part of the look is CSS custom properties, CSS rules on the labels, or options. The defaults
  are the package's own: the orange–grey–blue palette, with colours taken from the page.

### Before this name

The package began as the Seasonscape of sports.elnahal.com and was made a package of its own on
2026-12-08. It went from 0.1.0 to 0.11.0 under another name, privately, between 2026-12-08 and
2026-12-11, with the sports site as its first host. Along the way it made every part of the site's
look a setting rather than a default, swapped a magnifier for edges that hold the pointer, gained
the depth, high contrast, categories with lines between them and drawing by the pixel, and dropped
a "light" for playing a scape as sound. `docs/decisions.md` says why, and what was tried and dropped.
