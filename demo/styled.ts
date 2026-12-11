// A host's own look for elnascape, the part that is options (its colours and labels are CSS: the
// `.styled` rules in demo.css). It shows that a look is reached through settings alone: every choice
// is stated here, none is a default of the package's, and the package draws it with nothing else.

import type { Look } from '../src/core.ts';
import type { Motion } from '../src/scape.ts';

/** Black–white–gold, by the eleven steps, in bricks. */
export const STYLED_LOOK: Look = { palette: 'black-white-gold', scale: 'eleven', shape: 'bricks' };

/** Cells wider than they are high. */
export const STYLED_ASPECT = 0.6;

/** Slower than the package's own: the camera's glide, a series' fade, a crossfade, the first fill, the settle. */
export const STYLED_MOTION: Motion = { move: 900, swap: 520, recolor: 500, fill: 1800, drop: 6 };

/** For createScape and createThumbnails. */
export const STYLED_OPTIONS = { look: STYLED_LOOK, aspect: STYLED_ASPECT, motion: STYLED_MOTION };
