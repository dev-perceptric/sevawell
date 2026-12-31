/** Laptop: the note stays on it. The screen tips with the pointer, and the line being written is bright. */
import HL from './kernel.js';
import { alive, path } from './parts.js';
const { Cam, clamp, facing, fit, hull, mk, poly, prism, proj, put, rad, rings, rrect, seg, solid } = HL;

const X = 124, Y = 80, H = 5, REST = 104;
const ROWS = [[36, 66, 26], [36, 56, 66], [36, 48, 58], [36, 36, 22], [36, 26, 70], [36, 18, 44]];

function mount(ctx, value) {
  const C = Cam(45, 0.5, 1.7);
  fit(C, [[0, 0, 0], [X, 0, 0], [0, Y, 0], [X, Y, 0], [0, -18, 80], [X, -18, 80]], 200, 164);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  const [o, i] = rings(0, 0, X, Y, 6, 1.6), flat = (r, z) => poly(r.map((q) => P(q.u, q.v, z)));
  put(solid(g), prism(P, front, o, i, 0, H));
  // keys in rows, and the pad
  path(g, 'nf', flat(rrect(10, 9, X - 10, 44, 2.5), H));
  let keys = '';
  for (let y = 16; y < 44; y += 7) keys += seg(P(10, y, H), P(X - 10, y, H));
  for (let r = 0; r < 5; r++) for (let x = 18 + (r % 2) * 4; x < X - 12; x += 8) keys += seg(P(x, 9 + r * 7, H), P(x, 16 + r * 7, H));
  path(g, 'nf lo', keys);
  path(g, 'nf', flat(rrect(44, 51, 80, 73, 2.5), H));
  const back = path(g, 'sil'), glass = path(g, ''), side = path(g, 'nf lo'), menu = path(g, 'nf lo'), text = path(g, 'nf'), now = path(g, 'nf hi');

  let long = value;
  const life = alive(ctx, REST, (a) => {
    const c = Math.cos(rad(a)), n = Math.sin(rad(a));
    // a point of the screen, y up from the hinge and h behind the glass
    const at = (x, y, h) => P(x, y * c - h * n, H + y * n + h * c), on = (r, h) => r.map((q) => at(q.u, q.v, h));
    const edge = rrect(0, 1, X, 82, 6);
    back.setAttribute('d', poly(hull([...on(edge, 0), ...on(edge, 3)])));
    glass.setAttribute('d', poly(on(rrect(4, 5, X - 4, 78, 3), 0)));
    side.setAttribute('d', seg(at(28, 5, 0), at(28, 78, 0)));
    menu.setAttribute('d', [68, 58, 50, 42].map((y) => seg(at(10, y, 0), at(22, y, 0))).join(''));
    text.setAttribute('d', ROWS.slice(0, 5).map(([x, y, l]) => seg(at(x, y, 0), at(x + l, y, 0))).join(''));
    const [x, y, l] = ROWS[5];
    now.setAttribute('d', seg(at(x, y, 0), at(x + clamp((a - 78) / 40, 0.06, 1) * long, y, 0)));
  }, (p) => 78 + clamp((p[0] - 70) / 260, 0, 1) * 38);
  return { set: (v) => { long = v; life.redraw(); }, destroy: life.destroy };
}

export default {
  name: 'laptop',
  means: 'A laptop with a note on it: the screen tips as you move, and the last line gets written.',
  range: [44, 66, 76],
  tour: [[300, 130], [120, 170], [250, 200], null],
  mount,
};
