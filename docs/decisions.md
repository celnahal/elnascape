# Decisions

Why the package is as it is. Each entry is a choice made while building it, with its reason. Any of
them can be revisited: change it in a pull request, and say so here.

## The package

- **Framework-free TypeScript.** Compiled by `tsc` to ES modules with declarations, with no runtime
  dependencies, so that any host can use it, whatever it is built with. There are three entry points:
  `.` (the browser), `./core` and `./svg` (pure and safe in Node at build time), plus `./style.css`.
- **The host owns every word.** Every label and accessible name is an option (`labels`). The tooltip
  is either the package's own (`createTip`, a module of its own so that a host that leaves it out
  doesn't bundle it) or the host's, placed from the `tip` and `tiphide` events.
- **The look is settings, never defaults copied from a host.** Every part of the look is either CSS
  (custom properties, and rules on `.elnascape-label--*` that the canvas reads through hidden
  stand-ins) or an option (palette, scale, shape, aspect, timings). The package's defaults are its
  own: the orange–grey–blue palette, with its ink and surface taken from the page. A host's look is a
  preset on the host's side. A new visual decision becomes a setting, with a default of the
  package's own.
- **Both of the reader's controls for the depth are off by default** (`depthHandle`, `clickRows`). A
  host that drops the scape into a page gets the plain triangle; it turns them on when it wants them.
- **Versions stay below 1.0** while the API is still changing.

## Colours

- **The default palette is orange–grey–blue.** Blue and orange are the pair that colour-blind readers
  confuse least. Its colours were redrawn for 0.5.0 (below).
- **A palette is made for the page it is on (0.5.0).** Its middle is nearly the page's own colour, so that
  "nothing to see" looks like it, and its arms run away from the page: they darken on a light page and
  brighten on a dark one. This was measured on a near-black page (`#14171b`): red–white–blue's white
  middle stands at 17 to 1 there and its ends at 1.4 to 1, so the ordinary stretches shouted and the best
  and the worst faded. (Before, a middle like the page counted against a palette. The line around every
  scape holds its shape.) So `black-white-gold` has a dark form of its own, and `red-blue` pairs
  red–white–blue's colours on a light page with red–black–blue's on a dark one.
- **The two ends differ in lightness too (0.5.0).** Where both ends are equally dark, or equally bright,
  the best and the worst differ in hue alone: in grey they are all but one colour, and red-weak readers
  are left with little. Now one arm goes further than the other. In `red-blue` that is one colour left
  out, the navy on a light page and the palest red on a dark one.

  | The two ends apart (OKLab ΔE × 100) | Before | 0.5.0 | Least, red-weak or green-weak: before | 0.5.0 |
  |---|---|---|---|---|
  | `orange-grey-blue`, light page | 25.2 | 38.9 | 19.6 | 28.6 |
  | `orange-grey-blue`, dark page | 20.5 | 29.1 | 18.0 | 24.3 |
  | `black-white-gold`, dark page | 26.6 | 32.1 | 23.0 | 30.2 |
  | `red-blue`, light page (before: `red-white-blue`) | 19.8 | 28.9 | 12.2 | 23.3 |
  | `red-blue`, dark page (before: `red-black-blue`) | 22.1 | 27.7 | 16.1 | 21.0 |

  - **What it costs.** The two sides no longer weigh the same: in the default the first is the stronger
    end, in `red-blue` on a light page the last. And the default's middle is quieter: on a light page its
    palest orange and blue are 7.4 apart where they were 16.5, so which side of the middle a stretch
    falls on is harder to see just beside it. `look.lines: true` draws that border.
  - **None of it was tested on readers.** The distances are a formula's and the colour-blind views a model
    (Machado, Oliveira and Fernandes, 2009). The owner chose among drawings of each, on both pages
    (2026-12-12).
- **Gold on a dark page is grey to gold (0.5.0)**, not blue to gold, which is more vivid: the palette stays
  black, grey and gold, and the last recedes while the first glows.
- **`red-white-blue` and `red-black-blue` stay, unchanged**, one set of colours for both pages, for a host
  whose page is always light or always dark. They came with the Seasonscape of the sports site, the
  package's first host, as `black-white-gold` did.
- **A hole's colour may differ by page (0.4.0).** A hole has to stand off the colours around it and off
  the page. Measured for red and blue, with a near-white middle on a light page and a near-black one on
  a dark page, no one colour does both: black is 1.17 to 1 against a near-black page, white is the
  light page itself, a mid grey comes close to a colour of the scale, and the best a search found that
  stands off both pages is a vivid blue, which would read as data. A colour for each page does.
  - **One colour still means both pages**, so every palette already written draws as it did.
  - **On a dark page, the package's holes are white (0.5.0)**, in the palettes for both pages and in the
    categories. Black is 1.17 to 1 against `#14171b`, where a hole is easily missed. White is the brightest
    thing in the picture and can't be read as data: a grey was quieter, but too near the scale beside
    grey to gold.
- **The categories' default, `'eight'`,** is a validated categorical palette of eight in its own order.
  In a scape any two categories can touch, so every pair has to be told apart, not only neighbours in
  a list. Its first three are the only three that every reader tells apart pair by pair, on both
  pages; no four of the eight are. Any category past the palette's colours is a grey (`#b7b7b7` light,
  `#5e5e5e` dark), so colours never repeat by accident. The ground that a weak lead pales to is a
  neutral grey near the page's (`#e8e8e8` light, `#353535` dark).

## The timeline

- **The handles step aside for a short run (0.3.0).** The handles stood on the ends of the periods
  chosen, 14 pixels wide, each taking the pointer 10 pixels further for fingers. Under about 35 pixels
  (five years of 131 in a timeline 927 wide) every pixel of the run was one handle's or the other's: it
  could be resized and never slid (the owner met it, 2026-12-12). Giving up the fingers' margin would
  have fixed only runs wider than a handle. So the handles keep a gap between them (`handleGap`, 24
  pixels: the least target WCAG 2.2 asks for), and the margins never reach into it.
  - **The band's frame is then wider than what is chosen.** The shades say what is chosen, at least 2
    pixels of it, which the handles used to cover.
  - **They step aside by as much either way**, so that the run is in the middle of what slides it, and
    whichever way an end is dragged nothing jumps. At the timeline's very end a handle goes 7 pixels
    past it, rather than cover the run; a larger inset would have moved every host's timeline.
  - **An end dragged starts from where it is** and catches up with the pointer, a quarter faster or
    slower than it. Going straight to the pointer, as before, would have jumped by up to a handle's
    stand-off: four years of months in 620 pixels.
- **A date drags what it names (0.3.0)**: its end, or the run where the two are written as one. It is
  the larger target for a finger. On by default, unlike the depth's controls, since it adds nothing to
  the page; a host turns it off in CSS. The wash behind it is for a mouse only.
- **The band has keys (0.3.0)**, so that what a pointer can do a key can: it is a slider of its own
  between the two handles', a stop for Tab only with somewhere to slide.
- **Not done:** a bar of its own to slide by, under the timeline (it would make every host's timeline
  taller), and a key held while dragging (nobody would find it).

## Pointing

A cell can be a few pixels wide (125 periods in 620 pixels are 5 pixels each), too small to stay on
by hand.

- **The triangle's edges reach 40 pixels** past it (`reach`), not the whole stage: on a wide page with
  the triangle in the middle, the whole stage would point from far off.
- **A mouse points from anywhere on the page within that reach** (a listener on the window), since the
  triangle's top corners and foot touch its canvas's sides. Clicks open only on the canvas, so the
  scape never takes a host's click.
- **Not through what lies over the scape (0.2.1).** The listener on the window knows where the mouse
  is, not what it is on: with a host's panel open over the triangle, the mouse on the panel pointed at
  the stretches under it, and their tips came up over the panel (the first host met it, 2026-12-11).
  The scape now asks what the mouse is on (`src/cover.ts`).
  - **The scape tells by itself**, from the element under the mouse and its box. The other way was
    an attribute for a host to put on its panels: a host that forgot one would have the bug back, and
    the first host would have had to change its page.
  - **What the stage is inside is the page under it**, never over it. Anything else the mouse is on
    inside the canvas's box is over it, a host's own control in the stage too.
  - **Past the box, a box that overlaps the canvas's is over it.** A page can't say which of two
    elements is drawn on top without a hit test at every move. So a backdrop larger than the canvas
    and under it, where it is not one of the stage's ancestors, counts as over it from the reach;
    `pointer-events: none` on it says otherwise.
  - **A panel wholly beside the canvas is the page beside the scape**: nothing of the triangle is
    hidden there, and the edges reach across it as across a heading. An open popover or a modal
    dialog is over everything, wherever it is.
  - **A panel that opens under a mouse at rest** (by a key, say) leaves a tip that was up until the
    mouse moves: nothing tells the page. Before pointing again after a change of series or
    periods, the scape asks again what the mouse is on.
- **Beside a side, the pointer's height picks the stretch**, so that climbing a side is moving up or
  down.
- **A stretch holds the pointer 3 pixels past its border** (`hold`, at most nearly half a cell), so
  that a hand's tremor doesn't flick between two.
- **On touch**, a finger held still then slid points the same way. Lifted after sliding, it leaves a
  first tap rather than opening.

## Marks

- **A mark's shape is the host's (0.6.0)**: path data in a box, with the line it stands on. The first host
  wanted one picture for what it marks; the package ships only its dot. A picture of a host's own
  would be the host's look as a default, and some shapes that mean "won" belong to someone.
- **On the edge, not in the cells (0.6.0).** A period of a century-old series is 6 CSS pixels wide on a
  laptop and 2.7 on a phone. No shape inside that can be read, and a mouse run along the edge at 60
  pixels a second is over each for a tenth of a second. Standing on the edge, where the pointer runs
  anyway and nothing else is drawn, marks can be larger than their cells, and near the pointer larger
  still: at that speed each is at least 13 pixels tall for 1.2 seconds, on average over 25 marks among 120
  periods (measured in Chromium, 2026-12-12).
- **The period pointed at keeps its place; the others make way.** The other way, a lens that moves
  everything with the pointer, would have put a mark over a period that isn't its own just where the
  reader is looking. A mark moved aside has a line down to its own period.
- **They follow the period pointed at, not the pointer.** So every way of pointing does the same, the
  marks agree with the tip, and they are still while the pointer stays on one period.
- **The room they may take is bounded**: twice as far as they come up, and the canvas. Without that, on a
  phone with many marks, pointing at one period moved every mark along the edge. Where there isn't room
  for all, the far ones give way before the near, and each side uses its own room. The one pointed at
  always comes up in full: it is what the reader asked for.
- **At rest they may overlap** (five in a row on a phone are 14 pixels). Spreading them at rest was
  considered and left out: with no line, each would stand over a period that isn't its own. Pointed
  at, they part.
- **In the ink, rimmed in the page's colour**, where the dot is the other way about: a shape is read by
  its outline, and the same shape small in the ink reads further than a ring around it.
- **Drawn on the overlay**, with the periods' labels that make way for them, so that pointing never draws
  the triangle again. All of them glide the same share of the way each frame, so that two that are clear
  of one another where they were and where they are going are clear between. Once still, no frame is
  asked for.
- **Off by default**, with the dot as it was: standing marks move the periods' labels up, and without the
  funnel make the band over the triangle taller.

## Kinds of series

- **Categories are a series of their own kind** (`CategorySeries`), not a `place` read another way.
  A host's code reads right, and `Series` stays as it was, so no host's types break. There is no
  switch for paling: a host leaves `strength` out, or reads its own flag inside it and calls
  `placesChanged()`.
- **A place exactly on a line's level goes outward (0.4.0)**, away from the middle, on either side
  alike, whatever the scale. The eleven steps' colours already did, so that a picture and the same one
  turned round match. The lines counted it as over the level on both sides, so under the middle they
  ran on the wrong side of it. Ranks fall on the steps' edges often: fourth of five is exactly 0.25.
- **Lines between stretches are seams of the page by default.** Pale cells read better with lines in
  the ink; the README says how.

## Shapes

- **Hexagons (0.2.0), and no other new shape.** A stretch's cell must sit centred under its own
  periods, so the cells' middles are fixed: rows half a period apart, a row a length. With every cell
  the same shape and no gaps, that shape must tile the page by sliding alone, and the only convex
  shapes that do are parallelograms and hexagons whose opposite sides are parallel. Diamonds and
  bricks are the two ends of those hexagons (all slant, or none). Octagons, circles and triangles
  leave a gap or need a second tile, which would show something that is no stretch; they were
  sketched (2026-12-11) and left out.
- **The slant is fixed, a third of a row (`HEX_SLANT`)**, not an option: regular hexagons at an aspect
  of √3/2, and near enough at the default 0.8 (sides 0.57 and 0.53 of a period). The geometry is
  written with the slant as one constant, so an option for it later is plumbing, not new geometry.
- **Hexagons are drawn as diamonds are, not as bricks**: smoothed sides, one path a colour, the top
  row cut off at the top edge. A brick's edges are rounded to whole pixels; a slanted side can't be.

## Long series

- **Small cells are drawn by the pixel** (`src/pixels.ts`): each pixel takes the colour of the one
  stretch under its middle, never a blend. A blend would show a colour no stretch has. A scape looks
  continuous by having many periods, not by blending.
- **The switch is in CSS pixels**, not the device's, because shapes cost by the cell: 600 periods cost
  29 ms a frame as shapes at one device pixel to a CSS pixel, and 30 ms at two. Drawn by the pixel,
  they cost 2.7 ms.
- **Diamonds switch under 2 CSS pixels**: on shapes the slowest frame is then about 7 to 9 ms (300
  periods in 620 pixels), and under 2 pixels a cell the two drawings look alike. **Bricks switch under
  4**: their pixels are their shapes, and as shapes they cost the most (19 ms at 300 periods).
  **Hexagons switch under 4**, as bricks do, though their slanted sides then come out in steps: as
  shapes they cost the most of the three. On the GPU (`checks/frames.js`, `gpu: true`), a glide's
  frame as shapes at 200 periods (3.1 pixels a cell) took 16 ms and at 300 periods 65 ms, where
  diamonds took 2.8 and 5.3; by the pixel, 3.8 and 2.5 ms. At 150 periods (4.1 pixels), as shapes,
  8.1 ms, about what diamonds cost at 300 periods, just over their switch. Each
  colour is one path of many sides, and the cost grows faster than the cells. Filling the paths a few
  rows at a time was faster (13 ms at 300 periods) but left a seam between same-coloured neighbours
  at each join; each run as a box and triangles was no faster; a hexagon a path, slower.
- **Small cells come out a little deeper in colour** than shapes drew them, since shapes let the page
  through every seam between two colours. This was measured, and the README says it.

## Releasing

- **npm, under a scope, public since 0.1.1.** It began private, and private packages on npm must be
  scoped. The scope stayed as the name when it went public, with the repository, in 0.1.1.
- **MIT.** Chosen by the owner on 2026-12-11, over Apache-2.0, ISC, BSD, Blue Oak and MPL. ColorBrewer's
  two palettes keep their own licence, the Apache License 2.0, whose notice ships in `NOTICE`.
- **Only the Publish to npm workflow publishes**, by trusted publishing from GitHub's own runners, with no
  token of any kind in GitHub. It publishes the very tarball it has just installed and tested, so no
  token is needed to check the version afterwards either. Once the package's npm settings refuse tokens, npm itself enforces the rule, not a
  script that someone could skip. `scripts/guard.ts` stops an `npm publish` anywhere else by mistake.
  The rule came from an early version published from a branch that was never merged: work begun
  from `main` afterwards still had a feature that version had taken out.
- **`main` changes only through pull requests**, squash-merged, each passing Checks. A release is a
  tag made by the Release workflow on a commit of `main` that passed Checks (`PUBLISHING.md`).

## Tried and dropped

- **A magnifier** (in the first versions): a lens over the triangle to make small cells big enough to
  point at. It went away just where the reader wanted it, off the edge, and it was hard to stay on
  one cell inside it. The edges that hold the pointer replaced it.
- **Blending cells to look continuous** (when categories came): blending draws stretches that don't
  exist. Continuity comes from many periods instead.
- **A "light"** (`light()`, for a host that played a scape as sound): stretches lit in time with the
  sound. The package never played sound, and the light was its only part in it, so it came out until
  sound is designed again from the start.
- **A host's data as samples.** The first host's own data never went into the package or its
  repository. The samples are public domain or invented (`samples/README.md`).
