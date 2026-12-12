// A host's own shape for its marks, invented for the demo: a star on a stand. Path data in a box 16
// wide, standing on the line 15 down from its top: the star is filled, the stand stroked.

import type { MarkShape } from '../src/core.ts';

export const STAR: MarkShape = {
  box: 16,
  foot: 15,
  fill: 'M8 .3L9.6 4L13.7 4.4L10.7 7.2L11.5 11.2L8 9.1L4.5 11.2L5.3 7.2L2.3 4.4L6.4 4z',
  line: 'M8 8V14.2M4.2 14.2H11.8',
  width: 1.6,
};
