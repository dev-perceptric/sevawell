import HL from './kernel.js';
const { fillet } = HL;
/** A plus sign with rounded corners, centred on (x, y): r to the end of an arm, w half an arm's width. */
export const cross = (x, y, r, w) => fillet(
  [[w, r], [w, w], [r, w], [r, -w], [w, -w], [w, -r], [-w, -r], [-w, -w], [-r, -w], [-r, w], [-w, w], [-w, r]].map((p) => [x + p[0], y + p[1]]),
  [1.6, 0.8, 1.6, 1.6, 0.8, 1.6, 1.6, 0.8, 1.6, 1.6, 0.8, 1.6],
);
