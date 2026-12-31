/** Padlock: open at rest, because the work is not finished. Point low to press it shut. */
import HL from './kernel.js';
import { alive, path, tube } from './parts.js';
const { Cam, circ, clamp, facing, fit, mk, poly, prism, proj, put, rings, solid } = HL;

const X = 82, Y = 36, H = 66, REST = 0.8;

function mount(ctx, value) {
  const C = Cam(45, 0.42, 1.86);
  fit(C, [[0, Y, 0], [X, 0, 0], [X, Y, 0], [0, 0, H], [14, Y / 2, H + 62], [68, Y / 2, H + 62]], 200, 162);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  const [o, i] = rings(0, 0, X, Y, 9, 2);
  put(solid(g), prism(P, front, o, i, 0, H));
  // the two holes the shackle goes into
  const hole = (x) => path(g, '', poly(circ(6.6, 28).map((q) => P(x + q.u, Y / 2 + q.v, H))));
  const L = 16, R = X - 16;
  hole(L); hole(R);
  const bar = path(g, 'sil');
  // the keyhole, in the near wall
  const kx = X / 2, wall = (pts) => poly(pts.map(([x, z]) => P(x, Y, z)));
  const top = Array.from({ length: 29 }, (_, k) => { const a = rad(-55 + 290 * (k / 28)); return [kx + Math.cos(a) * 6.4, 38 + Math.sin(a) * 6.4]; });
  path(g, 'nf', wall(circ(15, 48).map((q) => [kx + q.u, 34 + q.v])));
  path(g, 'hi', wall([...top, [kx - 5.4, 22], [kx + 5.4, 22]]));

  let up = value;
  const life = alive(ctx, REST, (x) => {
    const z = H + x * up, r = (R - L) / 2, pts = [[L, z], [L, z + 9]];
    for (let k = 0; k <= 32; k++) { const a = Math.PI * (1 - k / 32); pts.push([X / 2 + Math.cos(a) * r, z + 14 + Math.sin(a) * r]); }
    pts.push([R, z + 9], [R, H]);
    bar.setAttribute('d', poly(tube(pts.map(([u, v]) => P(u, Y / 2, v)), 8)));
  }, (p) => clamp((230 - p[1]) / 120, 0, 1));
  return { set: (v) => { up = v; life.redraw(); }, destroy: life.destroy };
}
const rad = (d) => d * Math.PI / 180;

export default {
  name: 'padlock',
  means: 'A padlock that is still open: point low to press it shut.',
  range: [10, 18, 24],
  tour: [[200, 250], [230, 110], [190, 180], null],
  mount,
};
