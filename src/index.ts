// elnascape: scape plots for series. The browser entry: the live scape, thumbnails, and everything in
// ./core (pure). The build-time SVG renderer is at 'elnascape/svg'; the styles at 'elnascape/style.css'.

export * from './core.ts';
export { createScape, MOTION, REACH, HOLD, type Motion, type Scape, type ScapeOptions, type ScapeEvents, type Labels, type Cell, type Cause, type Via, type Box, type Tip } from './scape.ts';
export { HANDLE_GAP } from './brush.ts';
export { createTip, type TipContent } from './tip.ts';
export { createThumbnails, drawScape, type Thumbnails, type ThumbnailOptions, type DrawOptions } from './thumbnails.ts';
export { PIXEL_CELLS, type PixelCells } from './pixels.ts';
