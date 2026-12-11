# Changelog

Versions below 1.0 may change the API in a minor version. Each release's own notes, made from the
pull requests merged since the last, are on GitHub (`PUBLISHING.md`).

## 0.2.0 (unreleased)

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
