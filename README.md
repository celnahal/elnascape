# elnascape

Scape plots for series: every stretch of a series' consecutive periods drawn as one cell of a
triangle. The top row is the single periods. Each row down is a stretch one period longer. The point
at the bottom is the whole series. Each cell is coloured by its *place*, a number from 0 (last) to 1
(first), on a two-sided palette. In a series of the other kind it is coloured by its *category* (who
led the stretch, say), each category in a colour of its own (below, "Categories"). Lines between
stretches that differ are a setting of the look.

## An example

A series of yearly values, each stretch of years placed against every other stretch as long:

```ts
import { createScape } from '@elnahal/elnascape';
import '@elnahal/elnascape/style.css';

// Contiguous US mean temperature (°F), 2016 to 2025 (NOAA, nClimDiv)
const first = 2016;
const values = [54.9, 54.54, 53.51, 52.66, 54.36, 54.5, 53.38, 54.36, 55.48, 54.62];

/** The mean of the stretch of k + 1 years from year first + i. */
const mean = (i: number, k: number) => values.slice(i, i + k + 1).reduce((a, b) => a + b) / (k + 1);

const series = {
  first,
  last: first + values.length - 1,
  name: 'Contiguous US temperature',
  // the share of stretches as long with a lower mean: 0 the coldest, 1 the warmest
  place(i: number, k: number) {
    const others = Array.from({ length: values.length - k }, (_, j) => mean(j, k));
    const x = mean(i, k);
    return others.length > 1 ? others.filter((o) => o < x).length / (others.length - 1) : 0.5;
  },
};

const scape = createScape(document.getElementById('scape')!, series, {
  labels: { row: (n) => `${n} years` },
});
scape.on('point', ({ cell }) => console.log(cell)); // { a: 2019, b: 2021 }: the stretch pointed at
```

The same series as a picture at build time, in Node:

```ts
import { renderSvg } from '@elnahal/elnascape/svg';
writeFileSync('temperature.svg', renderSvg(series, { title: 'Contiguous US temperature' }));
```

## What it is

It comes in three parts, all framework-free:

- **The live scape** (`createScape`): a timeline of the series above its triangle. Drag the
  timeline's handles (or its band) to choose a run of periods and the triangle zooms so that the
  stretches inside fill it, joined to the timeline by a funnel. However short the run, it can be
  slid as well as resized (below, "The timeline"). Click a cell to open its stretch.
  The triangle's edges hold the pointer, so a hand can run along the top or up a side without
  falling off, however small the cells (below, "Pointing"). Arrow keys, Enter and Escape work on the
  triangle, and arrows, Page Up/Down, Home and End on the handles and the band. A handle on the triangle's right
  side cuts its rows at a depth: drag it up, and only the stretches up to that many periods stay
  (below, "The depth"). Every change animates unless the reader prefers reduced motion, or the
  host asks for it at once.
- **Thumbnails** (`createThumbnails`, `drawScape`): small scapes in canvases, drawn lazily as they
  come near the screen.
- **A static SVG** (`renderSvg`, from `@elnahal/elnascape/svg`): the same picture at build time, in
  Node, with no DOM.

The component knows nothing about what the periods or places mean. All the words around it
(pickers, legends, what a stretch means, the page's address) belong to the host, which drives the
scape through its methods and listens to its events.

The idea comes from the scape plots of music analysis (Müller and Jiang, *A scape plot
representation for visualizing repetitive structures of music recordings*, ISMIR 2012). This code
was first written as the Seasonscape of [sports.elnahal.com](https://sports.elnahal.com/seasonscape/).

## Install

```bash
npm install @elnahal/elnascape
```

## Use

```ts
import { createScape, createThumbnails } from '@elnahal/elnascape';
import '@elnahal/elnascape/style.css';

const series = {
  first: 1895, // periods are numbered as you like, consecutively: years, games, bars
  last: 2025,
  place: (i, k) => myPlace(1895 + i, k), // the stretch of k + 1 periods from period first + i: 0..1, or null
  marks: [{ period: 2024, strong: true }, 1917], // marked periods (a record, say): a dot each, or a shape of yours
  name: 'Contiguous US temperature',
};

const scape = createScape(document.getElementById('scape'), series, {
  labels: { period: (y) => String(y), row: (n) => `${n} years` },
});
scape.on('settle', ({ a, b, cause, step }) => updateAddress(a, b, step));
scape.on('point', ({ cell }) => writePlace(cell ?? scape.selection));
```

### The series

| Field | |
|---|---|
| `first`, `last` | The first and last period, inclusive. |
| `place(i, k)` | The place of the stretch of `k + 1` periods from period `first + i`: 0 (last) to 1 (first), or `null` for a stretch with no place (drawn in the palette's `gap` colour). Asked once per cell, then cached for that series object until `placesChanged()`. |
| `marks?` | Marked periods, as numbers or `{ period, strong? }`: a dot each, or as the `marks` option says (below, "Marks"). |
| `name?` | For the triangle's accessible name. |

How a place is worked out is up to the host: a rank among peers (`standing(rank, of)` turns one into
a place), a percentile among every stretch as long, or any statistic. To switch between ways of
working it out, read the current way inside `place` and call `placesChanged()`. The scape crossfades
to the new colours.

### Categories

A `CategorySeries` has a category for each stretch instead of a place: which of the
host's kinds led it, which key it was in, which origin was largest. Each category has a colour of
its own, and the scape, thumbnails and SVG draw it like any series: the same timeline, zoom,
pointing, keys and depth.

```ts
const kinds = ['Amber', 'Basalt', 'Cobalt'];
const series: CategorySeries = {
  first: 1926,
  last: 2005,
  category: (i, k) => leaderOf(i, k), // an index into the look's category colours, or null
  strength: (i, k) => leadOf(i, k) / 0.05, // optional: 1 (or more) full colour, toward 0 paler
  name: 'Who led',
};
const scape = createScape(el, series, { look: { ...DEFAULT_LOOK, lines: true } });
scape.on('point', ({ cell }) => writeLeader(cell)); // the words are the host's: name the category
```

| Field | |
|---|---|
| `category(i, k)` | The category of the stretch of `k + 1` periods from period `first + i`: 0 for the look's first colour, 1 for its second, and so on. One past its colours, or more, is drawn as *any other* (the palette's `other` grey), so colours never repeat by accident. `null` for none (the gap colour). Asked once per cell and cached, as `place` is. |
| `strength?(i, k)` | How far ahead the stretch's category is: 1 (or left out, or `null`) its full colour, toward 0 paler, to the palette's `ground` at 0, a neutral grey near the page's that means "neither". A winner picture hides how close a lead was; this shows it. How far is "far" is the host's choice. |
| `first`, `last`, `marks?`, `name?` | As for a `Series`. |

To let a reader switch between full and paler colours, read the host's own flag inside `strength` and
call `placesChanged()`: the scape crossfades. Who gets a colour of their own, who goes to any
other, and what a tie is, are the host's to decide.

The colours are the look's `categories`, `'eight'` by default: the eight of the dataviz skill's
validated categorical palette, in its order, for a light page and a dark one. In a scape **any two
categories can touch**, so every pair has to be told apart, not only neighbours in a list: the
first three (blue, orange, aqua) are, by every reader on either page, including readers with
protanopia or deuteranopia; no four of the eight are. With more than three, draw the lines between
them (`look.lines`), name the category in your tooltip or readout, and fold the rare ones into any
other; past about eight, colours stop being told apart at all. A palette of the host's own is a
`CategoryPalette`: `{ light: { colors, other, ground }, dark: { ... }, gap }`, at most 14 colours,
its `gap` one colour or one for each page (below, "A palette of your own").

For a legend, `categoryColors(look, theme, strength = 1)` gives `{ colors, other, gap }` as hex, at a
strength (several strengths make a paler-to-full key). `scape.colorOf(cell)` gives a stretch's own.

The kinds are told apart by `isCategorical(series)`. `Series` itself is unchanged (a place
series); the scape, thumbnails and SVG take `AnySeries`, either kind.

### Lines

`look.lines` draws lines along the cells' edges between stretches that differ:

- `true`: of a category series, where the category changes; of a place series, where the place
  crosses the middle (0.5: its two sides, which are two categories of a kind).
- a list of places (`[0.25, 0.5, 0.75]`): of a place series, where the place crosses any of them.
  A place exactly on one of them counts as past it, away from the middle, on either side alike: 0.25
  is under the line at 0.25, 0.75 over the line at 0.75. The scale `eleven` keeps the same rule, so
  lines at its steps' edges (`STEP_EDGES`, without its ends) run just where its colours change.

A stretch with none differs from every other; there is no line along the triangle's own edge. The
lines follow the cells exactly: steps where the cells are large, smooth to the eye where they are
small (where the cells are drawn by the pixel, found between neighbouring pixels: below, "Long
series"), and never a stretch that isn't there. They come and go with their rows (filling in, under a
cut) and glide with the camera. Their colour and width are CSS (`--elnascape-lines`, the surface by
default, as seams; `--elnascape-lines-width`, `1px`). Pale cells meet in pale seams: with
`strength`, lines in the ink read better (`--elnascape-lines: currentColor`, or a mix of it).

A series with a new name (renamed by its host, say, with the same places and periods) goes in with
`setSeries(renamed, { a, b, animate: false })`: the triangle's accessible name becomes the new
one, and nothing on screen moves. Without `animate: false` the scape fades the series out and in
again, though the picture is the same. At once is what `setSeries` does when motion is reduced:
the periods `a` to `b` shown, a fade still under way ended, the keyboard's cursor gone, a mouse
resting on the triangle pointing into the new series, and `settle` (cause `series`).

### `createScape(target, series, options)`

`target` is one element, in which the timeline and the triangle are made one above the other, or
`{ timeline, triangle }`, two elements the host places apart. The scape adds its own children and
classes to them, and any children the host put there stay, after the scape's.

| Option | Default | |
|---|---|---|
| `look` | `DEFAULT_LOOK` | `{ palette, scale, shape, categories?, lines? }`: `'orange-grey-blue'` (the default) `\| 'red-blue' \| 'black-white-gold' \| 'red-white-blue' \| 'red-black-blue'` (below, "The palettes"; or a `Palette` of your own), `'linear' \| 'eleven'`, `'diamonds' \| 'bricks' \| 'hexagons'` (below, "Shapes"); a category series' colours, `'eight'` (the default) or a `CategoryPalette` of your own; lines between stretches that differ, `true` or a list of places (above, "Lines"). |
| `theme` | `'auto'` | `'light' \| 'dark'`, the palette's colours to draw. `'auto'`: by the page behind the scape (`--elnascape-surface`). |
| `aspect` | `ASPECT` (0.8) | The triangle's height over its width. |
| `marks` | dots | How the marked periods are drawn: `{ shape, on, least, most, grown, near }` (below, "Marks"). |
| `motion` | `MOTION` | `{ move, swap, recolor, fill, drop, marks }`: how long the glide, a new series' fade, a crossfade and the first fill take (ms; 0 for none), how far a new series settles (px), and about how long marks on the edge take to come up. |
| `reducedMotion` | the system's | `boolean`, or a function asked at each move. |
| `funnel` | `'auto'` | The funnel between the timeline and the triangle: by default only where the timeline sits right above the triangle. |
| `handleGap` | `HANDLE_GAP` (24) | The least room between the timeline's handles (CSS pixels), where the periods shown are slid (below, "The timeline"). |
| `ticks` | `true` | Labels under the timeline. |
| `fillIn` | `true` | Fill in from the top row down the first time 35% of the triangle is in view. |
| `reach` | `REACH` (40) | How far outside the triangle (CSS pixels) the pointer still points at its edge. 0 for only inside. |
| `hold` | `HOLD` (3) | How far past its border (CSS pixels, at most nearly half a cell) the pointer goes before the stretch pointed at lets go. 0 for none. |
| `maxHeight` | none | The triangle's greatest height in CSS pixels. Otherwise it is as wide as its box. |
| `align`, `inset` | `'center'`, `0` | Centre the triangle, or put it at the start, keeping `inset` pixels free for the rows' labels. |
| `labels` | | `period(p, room?)`, `periodSpacing?(room)`, `tick(p)`, `row(length, whole, shown)`, `first`, `last`, `range`, `depth`, `name(series)`, `kind`. Every word the scape draws or gives a screen reader. |
| `tip` | none | `createTip((cell, via, hint) => ({ title, text?, lines? }))`: the package's own tooltip, with your words for a stretch (`null` for none). Each of `lines` has a mark's dot before it, or with `createTip(words, { mark })` a shape of yours. The scape destroys it with itself. Without it, place your own from the `tip`/`tiphide` events. `createTip` is its own module, so a host that leaves it out doesn't bundle it. |
| `depthHandle` | `false` | The depth's handle on the triangle's right side, for the reader (below, "The depth"). Without it a host can still cut the rows with `setDepth`, from a control of its own. |
| `rows` | the scape's own | Which rows are labelled down the triangle's left, by length: a list (`[5, 18, 25, 35]`), or `(shown, depth) => list`, asked at each draw. Exactly those, where they fit (below, "The depth"). |
| `clickRows` | `false` | A click or tap on a row's label cuts the rows there; on the last row shown's, every row again. |
| `pixelCells` | `PIXEL_CELLS` | Cells narrower than this many CSS pixels are drawn pixel by pixel (below, "Long series"): one width for every shape, or `{ diamonds, bricks, hexagons }`. By default diamonds under 2, bricks and hexagons under 4. `0` for shapes always. |

Methods: `setSeries(series, { a?, b?, animate? })` (fades the new series in where the last one was;
with `animate: false`, draws it there at once),
`show(a, b, { animate? })`, `showAll()`, `setDepth(periods | null, { animate? })`, `setLook(look)`,
`placesChanged()`, `setOptions(partial)` (it does only what the options that changed need: options
the same as before cost nothing), `layout()`, `refreshTheme()`, `measure()`, `colorOf(cell)`,
`hasGaps()`, `isOwnClick(event)`, `on(type, f)` (returns an unsubscribe function), `destroy()`.
Read-only: `series`, `selection`, `depth`, `pointed`, `busy`, `look`, and the elements `timeline`,
`stage`, `triangle`.

Events:

| Event | When |
|---|---|
| `settle { a, b, cause, step }` | The periods shown came to rest. `cause`: `api`, `series`, `drag`, `click`, `open`, `whole`, `key`. `step` is true for the reader's own moves, which a host may make a step in the browser's history. |
| `select { a, b }` | The periods chosen changed, settled or not (a drag in progress). |
| `point { cell, via }` | What is pointed at changed: the cell under the pointer, else the keyboard's cursor, else a first tap, else a period on the timeline. `null` when nothing is. |
| `cursor { cell }` | The keyboard's cursor moved (for a screen-reader announcement). |
| `tip { cell, via, x, y, gap, around?, above?, hint? }` / `tiphide { delay }` | Where a tooltip belongs: `gap` pixels off the point `x`, `y`, or for a finger over `around` (the box under it). `above`: marks have come up by the point, and a tip that goes over it belongs over this height (below, "Marks"). `hint: 'tap'`: a first tap, which a second opens. |
| `depth { depth, cause, step, done }` | The depth changed (`null`: every row). `done` is false while the reader drags its handle and true when it comes to rest, after its keys and after `setDepth`; `cause` `drag`, `key` or `api`; `step` true at the end of a drag that moved it. |

`via` in `point` and `tip`: `pointer` (a mouse), `keyboard`, `tap` (a first tap), `hold` (a finger
held and sliding) or `timeline`.

### Shapes

`look.shape` says how each stretch is drawn. All three put a stretch's cell under its own periods,
centred on their middle, a row down for each period longer; they differ in which neighbours a cell
shares a side with.

- **`'diamonds'`** (the default): the grid of first period by last period, turned. A diamond shares
  its sides with the four stretches a period longer or shorter at one end, so the stretches that start
  together run down in a straight line to the right, and those that end together to the left. The
  top row is half-diamonds, cut off at the top edge, and the triangle's sides are straight.
- **`'bricks'`**: each row a period longer and shifted half a brick. A brick shares its sides with all
  six neighbours: those four, and the stretches as long either side of it. The triangle's sides are
  steps.
- **`'hexagons'`**: laid out as bricks, with slanted tops and bottoms as diamonds have
  (`HEX_SLANT`, a third of a row: regular hexagons at an `aspect` of √3/2, close to them at the
  default 0.8). Six neighbours, as bricks have, and lines between stretches that differ
  (above, "Lines") run three ways, not two, so they follow a region's border more closely. The top
  row is cut off flat at the top edge, the triangle's sides are a sawtooth, and the depth's cut a
  zigzag, as the diamonds'.

Diamonds and bricks are the two ends of one family of hexagons: slant a brick's top and bottom all
the way and it is a diamond. Shapes that leave gaps or need a second kind of tile (octagons, circles,
triangles) are not offered: what shows in a gap stands for no stretch.

### Marks

A marked period (the series' `marks`) has a dot in its cell on the triangle's top row and on the
timeline. The `marks` option gives it a shape of your own, and stands it on the triangle's top edge:

```ts
const star: MarkShape = {
  box: 16, // how wide its box is, in the paths' units, with a little air
  foot: 15, // the line it stands on, this far down the box
  fill: 'M8 .3L9.6 4L13.7 4.4L10.7 7.2L11.5 11.2L8 9.1L4.5 11.2L5.3 7.2L2.3 4.4L6.4 4z', // filled
  line: 'M8 8V14.2M4.2 14.2H11.8', // stroked
  width: 1.6, // ... this wide
};
createScape(el, series, { marks: { shape: star, on: 'edge' } });
```

`fill` and `line` are an SVG path's `d`, either or both. The package ships no shape but its dot.

| Field | Default | |
|---|---|---|
| `shape` | `'dot'` | The dot, or a `MarkShape`. On the timeline too, in its band. |
| `on` | `'cells'` | `'cells'`: in the cells of the top row. `'edge'`: standing on the triangle's top edge, over their periods, and the periods' labels over them. |
| `least`, `most` | 9, 15 | On the edge, a mark is as tall as a period is wide, within these (CSS pixels). |
| `grown` | 26 | How tall the mark of the period pointed at comes up to be. `0`: they stay as they are. |
| `near` | 80 | How far from the period pointed at the others still come up, less the further off they are; never further than 14% of the triangle's width. |

The defaults are `MARKS`. `setOptions({ marks })` replaces the whole of it.

**On the edge, marks can be read however narrow the periods are.** Of a series of 120 periods, a period
is 7 pixels wide on a laptop and 3 on a phone, too small for any shape inside it. Near the period
pointed at, the marks come up:

- **The period pointed at keeps its place**: its own mark stands over it, or nothing does. The others
  move aside only as far as they must to stand clear of one another, each with a thin line down to its
  own period, and stay inside the canvas. Those far off don't move.
- **Where there is no room for all of it** (many marks on a phone), the others come up less far off, and
  the furthest overlap as they do at rest. The one pointed at always comes up in full.
- **By every way of pointing**: the mouse on the top row or over it, within the `reach`; a finger held
  and slid; the arrow keys; a period pointed at on the timeline. As the pointer goes down into the rows
  they go back by degrees, from 14 pixels down to 36, so that a hand that slips a row doesn't lose them.
- **Pointing is as it was**: the period is the one under the pointer, and the marks take no pointer
  themselves.
- **They glide**, about `motion.marks` ms behind the pointer (120), and with reduced motion change at
  once. Once still, nothing is drawn. Zooming, a change of series and the first fill carry them along.

A tip is kept off them: pointing from over the edge, or from the timeline above it, the `tip` event's
point is at the edge; for a finger, its `around` takes in the marks come up; and `above` says how high
they are, for a tip with no room under its point. `createTip` does all of that.

The funnel's band has room for marks of the default sizes. Without the funnel, or for taller ones, the
band over the triangle grows: `measure().top`, or before the scape is made `bandAbove(funnel, marks)`,
in `./core`.

Their colours are the ink with a rim of the page's colour, the other way about from the dot's
(below, "Styling"). Thumbnails and the SVG draw no marks.

### The timeline

The handles resize the periods shown; the band between them slides them, as many as they are. A
short run can be narrower than a handle (a year of 130 years of months is 5 pixels of 620), so the
handles never come nearer to each other than `handleGap`. Where the run is narrower, they stand
either side of it, the band between them still slides it, and the part of the timeline clear of the
shades is what is chosen. As the run widens the handles come back to its ends.

The dates over the timeline drag too: each the end it names, and where a run is short and they are
written as one ("1955 to 1957"), the run. For dates that are only words:

```css
.my-page .elnascape-tag { pointer-events: none; }
```

Dragging an end starts from where it is, wherever it was taken hold of, and the end is under the
pointer before long.

By keys, the band (`labels.range`, "Periods shown") slides the run: the arrows by one period, Page Up
and Down by ten, Home and End to either end of the series. Tab stops on it only while there is
somewhere to slide, so not while every period is shown.

### Pointing

A stretch's cell can be a few pixels wide (125 periods in 620 pixels are 5 pixels each), too small to
stay on by hand. So the triangle's edges reach past it: within `reach` pixels outside, the pointer
points at the nearest stretch on the edge. Over the top, it is the single period under the pointer;
beside a side, the stretch on that side at the pointer's height (from the first period on the left,
to the last on the right); under the foot, the periods shown. Along an edge only one direction
matters, so a hand runs along it from outside and stays on it: along the top for each period in
turn, or from the foot up a side. And the stretch pointed at holds the pointer until it is `hold`
pixels past its border, so that a hand's tremor doesn't flick between two.

A mouse points from anywhere on the page within the reach (the triangle's top corners and its foot
touch its canvas's sides), but not from the timeline, which points for itself, nor from another
scape, nor through anything of the page that lies over the scape: a panel, a menu, a bar stuck to
the top of the window, a dialog. A click opens what is pointed at where the click is on the scape's
canvas (`isOwnClick` is true there); the stage has `is-pointing` while the mouse points at a stretch
a click would open, and the cursor is then `zoom-in`.

What lies over the scape, the scape tells by itself, and a host sets nothing:

- **Inside the canvas's box**, whatever the mouse is on other than the canvas: a host's panel open
  over the triangle, or a control of the host's own in the stage.
- **Past the box**, where the reach goes at the triangle's corners and its foot: an element whose box
  overlaps the canvas's, and anything inside one (a button of a panel); and an open popover or a
  modal dialog, with its backdrop, wherever it is.

Over those the scape points at nothing, and a tip that was up goes as the mouse moves onto them. The
page beside the scape (a heading, a caption, a panel clear of the canvas) is not over it, and the
edges reach across it as ever. An element laid over the triangle that should let the pointer through,
a host's own drawing over it, takes `pointer-events: none`.

On touch, a first tap points at a stretch and a second on it opens it. A finger held still (350 ms)
points too, and then slides, with the same edges: the tip goes over the finger (`around`) and the
page doesn't scroll until it is lifted. Lifting leaves the last stretch as a first tap.

Escape on the triangle shows the whole series. When the whole series is already shown, the scape
leaves the key alone (it doesn't call `preventDefault`), so a host can use it to close a full-window
view.

### The depth

The triangle's rows can be cut: `setDepth(20)` keeps the stretches of up to 20 periods (the top 20
rows, a band as wide as the triangle) and leaves out the longer ones, as a reader whose memory is 20
periods long would see the series. The periods shown stay as they were; the depth is a second
choice, down the triangle, beside the timeline's choice along it.

- **Where the rows are cut**, diamonds and hexagons end in a zigzag, the lower sides of the last row's
  cells (each one a whole stretch of that length); bricks along the last row's foot. The rows under the cut
  stay where they were, faint, so that nothing on the page moves, and they can't be pointed at,
  opened or stepped to. Just under the cut (within `reach`), the pointer points at the last row's
  stretch over it, as under the foot.
- **Faint, or gone**: `--elnascape-below-depth` says how strongly the rows under the cut are drawn,
  from 0 to 1 (default 0.12). `0` leaves them out, with their line and (unless told otherwise, below)
  their labels: the space stays empty.
- **Their labels, as strong as a host says**: `--elnascape-below-depth-labels`, from 0 to 1, says how
  strongly the rows' labels under the cut are drawn, apart from the rows. `1` draws them as the ones
  above, and with `clickRows` they stay clickable even where the rows under the cut are gone
  (`--elnascape-below-depth: 0`): the bottom of the triangle hidden, its lengths still down the left
  to cut at. `0` leaves them out. Left as it is (`auto`), half strength where the rows there are drawn
  at all, none where they aren't. While the cut glides, a label goes from one strength to the other
  as its row does.
- **The depth is in periods, not rows of the screen.** It stays as the timeline zooms and as the
  series changes; where fewer periods are shown than the depth, every row is. `depth` reads it
  (`null` for every row).
- **The reader's own handle** (`depthHandle: true`; off by default) sits on the triangle's right side where the
  rows are cut, at the foot where they aren't. Dragged up and down it cuts a row at a time; dragged to
  the foot, it cuts none. Keys: up or left a row fewer, down or right a row more, Page Up and Down ten,
  Home one period, End every row. Its value (`labels.row`) shows beside it when the rows are cut and
  while it is held; its accessible name is `labels.depth`.
- **The rows' labels** ("20 periods" down the left side) cut the rows too: a click (or a tap) on one
  cuts them there, and on the last row shown's gives every row back (`clickRows: true`; off by default). Under
  the cut they are drawn at half strength, where the rows there are drawn at all, unless
  `--elnascape-below-depth-labels` says otherwise; a label not drawn can't be clicked. The stage has
  `is-row` while the mouse is on one, and the cursor is then `pointer`.
- **Which rows are labelled is the host's** (`rows`): `[5, 18, 25, 35]`, say, and only those, where
  they fit (a label within 15 pixels of the one above it, or with no room beside the triangle, is left
  out: `inset` makes room). Or a function of the periods shown and the depth, to add the cut's own
  row, say. Left out, the scape's own: 1, 5, 10, 20, 25, 50, 75, 100 ... periods, the last row shown
  and the bottom row. The words are `labels.row`'s either way.
- **A host's own control** calls `setDepth` and listens for `depth`: a picker of round numbers
  (10, 20, 30 periods), say, kept in step with the handle. The demo has one, and a choice of faint
  or hidden rows under the cut, of their labels as the scape's own or as those above, and of its own
  row labels.

### Sizing

The triangle is as wide as its box (or `maxHeight / aspect`), and the scape sets its box's height:
`measure()` returns the band above the triangle (`top`: the funnel and labels), the room below it,
the aspect and the size it took. A host that fits the scape to a window works from those (and
the exported `ASPECT`, `FUNNEL`, `LABELS`, `BOTTOM`, `ROW_ROOM` and `bandAbove`), then sets `maxHeight`.

#### Before the script

The scape's boxes are empty until its script runs. To have the page in its final shape before that,
so that nothing moves as the scape comes in, write the two boxes in your markup with the classes the
scape will give them, and pass them to `createScape(..., { timeline, triangle })`:

```html
<div class="elnascape elnascape-timeline"></div>   <!-- with ticks: false, add is-tickless -->
<div class="elnascape elnascape-stage"></div>
```

The stylesheet gives the timeline its height, and the stage, until the scape takes it (`is-mounted`),
the room in `--elnascape-room`: a length, or a percentage of the box's width. The default,
`calc(56px + 80%)`, is a triangle as wide as the box at the default aspect, with the funnel and labels
above it and the room below. If your options size it otherwise (`aspect`, `maxHeight`, `inset`, or a
timeline elsewhere, which leaves out the funnel: 26px of bands, not 56px, or 41px with marks on the
edge), set it to match:

```css
.my-page .elnascape-stage { --elnascape-room: calc(26px + 100%); } /* square cells, no funnel */
```

On destroy, the scape takes off only the classes it added.

#### Drawn before the call returns

A layout that changes the scape's size draws it again at once, before `createScape`, `setOptions` or
`layout()` returns (and, for a box that changed size by itself, in the frame the scape notices it):
a canvas given a new size is wiped, and no frame is painted with it blank. An animation under way
goes on from there in the frames after.

### Long series

A scape looks continuous by having many periods (a temperature a day, a river's flow a week, the bars
of a piece of music): hundreds to thousands, not blended colours. Drawn as shapes, a picture costs as
much as it has cells, and 1,500 periods have 1,125,750. So where cells are narrower than
`pixelCells` (by default diamonds under 2 CSS pixels, bricks and hexagons under 4), the scape and the thumbnails
draw them pixel by pixel: each device pixel takes the colour of the one stretch under its middle
(`src/pixels.ts`). A picture then costs as much as it has pixels, whatever the series' length.

A frame of a glide in a scape 620 CSS pixels wide (Chrome on the GPU, `checks/frames.js`):

| Periods | Cells (CSS px) | Diamonds, shapes always | Diamonds | Bricks, shapes always | Bricks |
|---|---|---|---|---|---|
| 40 | 15.5 | 0.8 ms | 0.7 ms | 0.6 ms | 0.6 ms |
| 120 | 5.2 | 1.8 ms | 1.7 ms | 2.9 ms | 2.8 ms |
| 300 | 2.1 | 7.5 ms | 6.6 ms (shapes) | 19 ms | 2.4 ms |
| 600 | 1.0 | 29 ms | 2.7 ms | 57 ms | 2.5 ms |
| 1,500 | 0.4 | crashed the tab | 2.7 ms | not run | 3.4 ms |

On a screen of two device pixels to a CSS pixel, the shapes cost as much (they cost by the cell: 600
periods, 30 ms and 63 ms), and the pixels, four times as many, 8 to 10 ms.

What changes, and what doesn't:

- **Everything drawn over the cells is as before**: the camera's glide, the first fill, the depth
  cut, a new look's crossfade and a new series' fade, the funnel, the marks, the ring around
  the stretch pointed at; every shape, both kinds of series, light and dark pages, forced colours.
  Pointing never looked at the drawing. The lines are found between neighbouring pixels whose
  stretches' classes differ, as wide as `--elnascape-lines-width`, in `--elnascape-lines`.
- **Every pixel is a stretch that is there.** Where several stretches share a pixel, one of them shows
  (the one under its middle), never a blend of their colours, which would be a colour no stretch has.
- **Bricks are the same** at rest: a brick is the pixels inside its edges, rounded as its shape rounds
  them. While they fade, a level or two of 255 apart (they fade as one picture, not brick by brick).
- **Diamonds lose their smoothed edges**, at under 2 CSS pixels a blur of a pixel or so.
- **Hexagons lose their smoothed edges** under 4 CSS pixels: their slants come out in steps of a
  pixel. As shapes they cost the most of the three, each colour one path of many sides: a frame of a
  glide (Chrome on the GPU, 620 CSS pixels) at 150 periods took 8.1 ms where diamonds took 3.1, and
  as shapes at 200 and 300 periods 16 and 65 ms. By the pixel, 3.8 and 2.5 ms.
- **Small cells are a little deeper in colour.** Shapes let the page through where two colours meet
  (each colour is one shape, and two shapes' smoothed edges don't quite cover a pixel between them);
  where cells are small nearly every pixel is such a seam, and a smooth series' picture at 1 to 2
  pixels a cell has 80 to 86% of its ink. Drawn by pixels it has all of it. A glide across the switch
  deepens the colours in one frame by about that much.

`pixelCells: 0` draws shapes always; `Infinity`, pixels always; `{ diamonds: 1 }`, a
width of the host's own for one shape. `createThumbnails` and `drawScape` take the same option. The
static SVG is not changed: it is vector, a shape per cell, at any length (at 1,500 periods, 10 MB).

### Styling

Everything the scape looks like comes from CSS and the options above. Nothing about any host's look
is built in. Left alone, it takes the page it's on: its ink is the text's colour (`currentColor`),
its surface the page's background (`Canvas`), and its greys are mixes of the two. Its palette is
its own orange–grey–blue.

Set any of these on an element above the scape:

| Property | What it colours | Default |
|---|---|---|
| `--elnascape-ink` | rings, guides, the band and handles, the tags | the text's colour |
| `--elnascape-ink-3` | labels, the ghost handle | a mix of text and page |
| `--elnascape-surface` | halos, shades, the tooltip's ground; also picks the palette's light or dark colours | the page's background |
| `--elnascape-axis` | ticks, the funnel's sides, the rows' marks | a mix of text and page |
| `--elnascape-edge` | the line around the triangle | the axis |
| `--elnascape-funnel` | the funnel's fill | a faint wash of the text's colour |
| `--elnascape-mark-fill`, `--elnascape-mark-stroke` | a marked period's dot and its ring; a shape of your own and its rim | the surface, the ink; for a shape the ink, the surface |
| `--elnascape-mark-stroke-width` | how wide a shape's rim is (`0` for none) | `1px` |
| `--elnascape-mark-line` | the line from a mark that has moved aside down to its period | the lesser ink (`--elnascape-ink-3`) |
| `--elnascape-below-depth` | how strongly the rows under a cut are drawn, 0 to 1 (`setDepth`) | `0.12` |
| `--elnascape-below-depth-labels` | how strongly the rows' labels under a cut are drawn, 0 to 1 (`1`: as those above, and clickable with the rows gone) | `auto`: half, where the rows there are drawn |
| `--elnascape-lines` | the look's lines between stretches that differ (`look.lines`) | the surface, as seams |
| `--elnascape-lines-width` | their width (`0` for none) | `1px` |
| `--elnascape-font` | every label's font family | inherited |
| `--elnascape-room` | the stage's height before the script (below, "Before the script") | `calc(56px + 80%)` |

The canvas's words are styled with ordinary CSS rules, for font and colour:
`.elnascape-label--period` (the periods over the triangle), `.elnascape-label--row` (the rows'
lengths), `.elnascape-label--tick` (under the timeline). The canvas reads them through hidden
stand-ins. The tags over the timeline (`.elnascape-tag`) take the page's line height, and have a faint
wash of the ink behind them under the mouse (`.elnascape-tag::before`). The rest has
stable class names (`.elnascape-timeline`, `.elnascape-band`,
`.elnascape-handle`, `.elnascape-stage`, `.elnascape-overlay`, `.elnascape-depth` and its
`.elnascape-depth-tag`, ...). Call `refreshTheme()` after a
change.

**Forced colours** (Windows' high contrast, or a browser told to use the reader's own colours): the
browser repaints a page's colours in the reader's system colours, but not what a canvas draws, so the
scape does it for its canvases. Its frame takes the system's colours, whatever the `--elnascape-*`
properties say, as the rest of the page does: ink, labels, axis, line and marks in the text's colour
(`CanvasText`; the dot ringed in it, a shape rimmed in the other), the surface in the background's (`Canvas`), the ghost handle in `GrayText`, and the
funnel is only its two sides. The lines between stretches are seams of
`Canvas`. The cells keep their palette, since they are the data (as a legend's
swatches keep theirs), and the palette's light or dark colours follow the system's background. The
shades, the handles and the mark under the timeline keep their fills, in those system colours. It
follows forced colours as they come and go. The static SVG is a picture: browsers leave its colours
alone.

For example, a host's whole look can be a few properties and rules, with the palette, scale, shape,
aspect and motion as options (the demo's Style "a host's own": `.styled` in `demo/demo.css`, and
`demo/styled.ts`). The sports site's Seasonscape is drawn this way, with settings of its own and
nothing built in:

```css
.my-page {
  --elnascape-ink: var(--ink);
  --elnascape-surface: var(--surface);
  --elnascape-axis: var(--axis);
  --elnascape-funnel: var(--accent-wash);
}
.my-page .elnascape-label { font-size: 11px; }
.my-page .elnascape-label--period { font-weight: 600; }
```

#### The palettes

| Name | On a light page, last to first | On a dark page | Holes |
|---|---|---|---|
| `orange-grey-blue` (the default) | orange, pale grey, navy | orange, dark grey, pale sky | black; white |
| `red-blue` | dark red, near-white, blue | red, near-black, light blue | black; white |
| `black-white-gold` | black, near-white, old gold | mid grey, near-black, bright gold | dark blue; white |
| `red-white-blue` | dark red, near-white, navy | the same | black |
| `red-black-blue` | light red, near-black, light blue | the same | white |

The first three are each made for both pages: the middle is nearly the page, so that "nothing to see"
looks like it, and the strongest colours are at the ends, one darker than the other, so that last and
first differ in lightness as well as in hue. The last two are one set of colours for both pages, and
belong on one: `red-white-blue` on a light page, `red-black-blue` on a dark one. On the other, the middle
glares and the ends fade; `red-blue` is the two of them together.

Which end is which is a convention (red is worst to one reader and hottest to another), so say it in words
on your legend.

#### A palette of your own

`look.palette` takes a `Palette` as well as a name: the middle's colour and each arm's, from the middle
out, for a light page and for a dark one, and `gap`, the colour of a hole (a stretch with no place).

```ts
const palette: Palette = {
  light: { mid: '#f7f7f7', good: ['#92c5de', '#2166ac'], bad: ['#f4a582', '#b2182b'] },
  dark: { mid: '#0b0b0b', good: ['#255691', '#569df6'], bad: ['#8c342e', '#f06c61'] },
  gap: { light: '#000000', dark: '#ffffff' }, // or one colour for both pages
};
```

A hole has to stand off the colours around it and off the page. A colour that does both on a light
page seldom does on a dark one (black is 21 to 1 against white, and 1.2 to 1 against a near-black
page), so `gap` may be one colour for each page. The scape, thumbnails and the SVG (`colors:
'auto'` too) draw the page's. For a legend's key, `gapOf(palette, theme)` gives the page's colour, of a
`CategoryPalette` as well. An arm may have any number of colours, blended evenly along it; the scale
`eleven` draws the palette's own colours where an arm has five, and blends of them where it has more or
fewer.

### Thumbnails

```ts
const thumbs = createThumbnails({ look });
for (const [canvas, s] of pairs) thumbs.add(canvas, s); // drawn when near the screen, a few a frame
thumbs.setLook(look); thumbs.placesChanged(); // redraws what is due
```

Small cells are drawn pixel by pixel, as in the scape (above, "Long series"): a thumbnail of 1,500
periods costs as little as one of 40 (180 by 144 pixels: under a millisecond, where shapes took 300). `createThumbnails({ pixelCells })` and `drawScape(canvas,
series, { pixelCells })` take the scape's option.

### SVG, at build time

```ts
import { renderSvg } from '@elnahal/elnascape/svg';
writeFileSync('temperature.svg', renderSvg(series, { title: 'Contiguous US temperature', look }));
// the line's colours on a light and a dark page (there is no CSS in a picture used as a file), the aspect:
renderSvg(series, { look, edge: { light: '#c2c6cc', dark: '#474e57' }, aspect: 0.8 });
// a run of periods, decades along the top, fixed light colours, smooth edges, inline in a page:
renderSvg(series, { range: { from: 1933, to: 2014 }, ticks: { every: 10 }, colors: 'light', outline: false, crisp: false, id: 'temps' });
// a name and a description, for a screen reader: what the picture shows, in the host's words
renderSvg(series, { id: 'rain', title: 'Rainfall', desc: 'Wet years from 1970 to 1985, dry ones in the 1930s.' });
// a category series, with lines between its categories, in a colour and width of the host's own
renderSvg(leaders, { look: { ...DEFAULT_LOOK, lines: true }, linesColor: { light: '#ffffff', dark: '#14171b' }, linesWidth: 1.5 });
```

A category series is drawn in its categories, each in 8 strengths (fewer than the canvas's 16, for a
smaller file). The lines are one path, joined into runs, a constant width on screen
(`vector-effect: non-scaling-stroke`) whatever the picture's size: `linesWidth` (default 1) in its
`linesColor` (default white on a light page and a near-black on a dark one, as seams, since a picture
has no CSS to take the page's colour from).

`title` is the picture's `<title>`, its accessible name, and `desc` its `<desc>`, its description
(the words a page would give it as alt text, say). With an `id` the picture is `role="img"`, its
`aria-labelledby` naming the title and `aria-describedby` the description; without one, the two
elements alone, which a browser reads the same way from a file.

To put a picture inline in a page (rather than as a file or an `<img>`), give it an `id`, its own in
that page: the clip's id and the title's are made from it. Fixed colours (`colors: 'light'` or
`'dark'`) are fills on the shapes, with no `<style>` at all. `'auto'` colours need a `<style>` for the
dark page's rule, and its classes are named after the `id` (`.temps-b3`), so two pictures in one page
never colour each other's cells. `crisp` (default true) draws with crisp edges: no hairline seams where
two colours meet, but the diamonds' and hexagons' slanted sides in steps.

### The pure core (`@elnahal/elnascape/core`)

Everything without a DOM: `cellIndex`, `cellCount`, `colorSteps`, `lookColors`, `lookCss`,
`bandAbove` (the band over the triangle, for a host that works out its page first),
`legendGradient` (a legend's CSS gradient for a look, so that a host's legend can't disagree with
the picture), `gapOf` (a palette's colour for a hole, on a page), for categories `isCategorical`,
`categorySteps`, `categoryColors` (a legend's colours),
`categoryCss`, `CATEGORY_PALETTES`, and for either kind `stepsFor` and `cssFor` (a series' bytes and
the colours they index, for a host that draws its own), `scaleOf`, `standing`, `encodeSmall`/`smallAt` (one character per small number, for
hosts that pack their data), `outlineOf`/`outlineUnder` (the line around a triangle, whole or cut at
a depth), `PALETTES`, `EDGE`, and the geometry constants.

## Develop

```bash
npm install
npm run hooks:install   # once per clone: the type check and tests before every commit
npm run dev             # the demo, http://localhost:5173/demo/
npm test                # unit tests (node --test)
npm run check           # types
npm run build           # dist/
npm run pack:check      # the files a release would hold
```

`main` changes only through pull requests, squash-merged, each passing Checks
(`.github/workflows/checks.yml`). Versions reach npm only through Release and Publish to npm
(`PUBLISHING.md`); `npm publish` anywhere else stops (`scripts/guard.ts`).

`checks/at-once.js` measures a change of series frame by frame, in the demo's console (its header
says how); `checks/frames.js`, how long a picture and a glide take at 40 to 1,500 periods; and
`checks/old-new.js` compares the live canvases and thumbnails of two copies of `src` (an earlier one
copied into `checks/out/`), frame by frame, through every animation. `checks/covered.js` moves a
mouse over panels, a dialog and a popover laid over a scape and beside it, and says where it points.
`checks/marks.js` points along marks on the edge by mouse, finger, keys and timeline, and measures what
is drawn.
`checks/slide.js` slides and resizes runs of 1 to 960 periods on the timeline, at a page's width and a
phone's.
`checks/pack.js` and
`checks/svg-in-node.js` are run by Checks and Publish to npm.

The demo (`demo/`) is a small host. `demo/samples.ts` makes series of the sample data
(`samples/README.md`) with two ways of placing a stretch, and works as a template for any host. Its
Marks picker stands a star of its own (`demo/star.ts`) on the edge.
`demo/categories.html` is a host of category series: invented kinds with fads, who leads every
stretch, with lines, strength, thumbnails, the SVG and a legend from `categoryColors`.

Why things are as they are: `docs/decisions.md`. What changed in each version: `CHANGELOG.md`.

## Credits

- The scape plot: Meinard Müller and Nanzhu Jiang, *A scape plot representation for visualizing
  repetitive structures of music recordings*, ISMIR 2012.
- `red-white-blue`, `red-blue` on a light page (without its darkest blue) and the grey arm of
  `black-white-gold` on a light page are ColorBrewer's RdBu and RdGy (Cynthia Brewer, Mark Harrower and
  The Pennsylvania State University, Apache License 2.0).
- The demo's sample data: NOAA National Centers for Environmental Information, nClimDiv
  (`samples/README.md`).

## Licence

MIT (`LICENSE`). ColorBrewer's palettes, RdBu and RdGy, are under their own notice and the Apache
License 2.0 (`NOTICE`). Both files ship in the package.

## More

See more at [sports.elnahal.com](https://sports.elnahal.com).

Follow [elnahal.com](https://elnahal.com) for all your elnahal related media needs.
