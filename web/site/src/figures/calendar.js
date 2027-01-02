/** Calendar: a month lying flat, with one visit standing up from its day. The pointer picks the day. */
import HL from './kernel.js';
import { alive, path } from './parts.js';
const { Cam, clamp, facing, fit, mk, prism, proj, put, rings, rrect, poly, seg, solid, unproj } = HL;

const COLS = 5, ROWS = 4, CELL = 24, GAP = 5, LEFT = 10, TOP = 34;
const X = LEFT * 2 + COLS * CELL + (COLS - 1) * GAP, Y = TOP + ROWS * CELL + (ROWS - 1) * GAP + 10, H = 8, REST = 12;
/** Days that are taken, so the picture reads as a working week. */
const BUSY = new Set([1, 5, 8, 14, 16]);

function mount(ctx, value) {
  const C = Cam(45, 0.5, 1.5);
  fit(C, [[0, 0, 0], [X, 0, 0], [0, Y, 0], [X, Y, 0], [X / 2, Y / 2, 44]], 200, 164);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  const slab = (x0, y0, x1, y1, r, z0, z1, into = solid(g)) => { const [o, i] = rings(x0, y0, x1, y1, r, 1.4); put(into, prism(P, front, o, i, z0, z1)); };
  const spot = (i) => [LEFT + (i % COLS) * (CELL + GAP), TOP + Math.floor(i / COLS) * (CELL + GAP)];

  slab(0, 0, X, Y, 9, 0, H);
  path(g, 'nf', seg(P(0, 25, H), P(X, 25, H)));
  path(g, 'nf hi', seg(P(LEFT + 2, 13, H), P(LEFT + 44, 13, H)));
  for (let i = 0; i < COLS * ROWS; i++) {
    const [x, y] = spot(i);
    path(g, 'nf', poly(rrect(x, y, x + CELL, y + CELL, 4).map((q) => P(q.u, q.v, H))));
    if (BUSY.has(i)) path(g, 'nf lo', seg(P(x + 6, y + 9, H), P(x + CELL - 6, y + 9, H)) + seg(P(x + 6, y + 15, H), P(x + CELL - 10, y + 15, H)));
  }
  // the rings it hangs from
  for (const x of [X * 0.3, X * 0.7]) slab(x - 4, -3, x + 4, 8, 3, H, H + 7);

  const up = mk('g', { class: 'booked' }, g);
  let tall = value, at = REST;
  const draw = (h) => {
    up.replaceChildren();
    const [x, y] = spot(at);
    slab(x, y, x + CELL, y + CELL, 4, H, H + Math.max(0.6, h), solid(up));
    const z = H + Math.max(0.6, h);
    path(up, 'nf hi', `${seg(P(x + 7, y + 12, z), P(x + 11, y + 17, z))}${seg(P(x + 11, y + 17, z), P(x + 18, y + 8, z))}`);
  };
  const life = alive(ctx, 26 * tall, draw, (p) => {
    const [x, y] = unproj(C, p[0], p[1], H);
    at = clamp(Math.floor((y - TOP) / (CELL + GAP)), 0, ROWS - 1) * COLS + clamp(Math.floor((x - LEFT) / (CELL + GAP)), 0, COLS - 1);
    life.redraw();
    return 34 * tall;
  });
  return { set: (v) => { tall = v; life.redraw(); }, destroy: life.destroy };
}

export default {
  name: 'calendar',
  means: 'A month on a calendar: the day you point at stands up as a booked visit.',
  rules: [1, 4, 5, 8],
  range: [0.6, 1, 1.5],
  tour: [[170, 150], [240, 190], [150, 200], null],
  mount,
};
