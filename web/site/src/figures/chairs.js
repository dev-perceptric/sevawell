/** Chairs: two armchairs at an angle, as in a therapy room. The bright line is the talk, going from one to the other. */
import HL from './kernel.js';
import { alive, path } from './parts.js';
const { Cam, circ, clamp, facing, fit, mk, open, place, prism, proj, put, rings, solid } = HL;

const S = 48, AT = 54, REST = 0.68;

function mount(ctx, value) {
  const C = Cam(45, 0.5, 1.8);
  fit(C, [[0, AT + S, 0], [AT + S, 0, 0], [0, AT, 58], [AT, 0, 58], [AT, AT + S, 0], [30, 30, 40], [84, 84, 0]], 200, 164);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  // swap turns the chair that faces right into the one that faces left
  const box = (swap, x0, y0, x1, y1, r, z0, z1) => {
    const [o, i] = swap ? rings(y0, x0, y1, x1, r, 1.8) : rings(x0, y0, x1, y1, r, 1.8);
    put(solid(g), prism(P, front, o, i, z0, z1));
  };
  const spot = (r, z0, z1) => { const m = (q) => ({ ...q, u: q.u + 24, v: q.v + 24 }); put(solid(g), prism(P, front, circ(r, 40).map(m), circ(r - 1.4, 40).map(m), z0, z1)); };
  // a small table in the corner, with a cup
  spot(9, 0, 2); spot(2.4, 2, 27); spot(17, 27, 30); spot(4.6, 30, 38);
  for (const swap of [true, false]) {
    box(swap, 0, AT, 12, AT + S, 5, 4, 56);
    box(swap, 9, AT, S, AT + 10, 4.5, 4, 33);
    box(swap, 11, AT + 9, S, AT + S - 9, 4, 4, 17);
    box(swap, 11, AT + 9.5, S + 1.5, AT + S - 9.5, 5, 17, 24);
    box(swap, 9, AT + S - 10, S, AT + S, 4.5, 4, 33);
  }
  const all = path(g, 'nf dash'), said = path(g, 'nf hi'), dot = mk('circle', { r: 3.4, class: 'dot' }, g);

  let high = value;
  const life = alive(ctx, REST, (x) => {
    // from the seat on the left to the seat on the right
    const a = [34, AT + S / 2, 30], b = [AT + S / 2, 34, 30], pts = [];
    for (let k = 0; k <= 60; k++) { const t = k / 60, h = Math.sin(Math.PI * t); pts.push(P(a[0] + (b[0] - a[0]) * t + h * 12, a[1] + (b[1] - a[1]) * t + h * 12, 30 + h * high)); }
    const n = Math.round(clamp(x, 0, 1) * 60);
    all.setAttribute('d', open(pts));
    said.setAttribute('d', open(pts.slice(0, n + 1)));
    place(dot, pts[n]);
  }, (p) => clamp((p[0] - 110) / 180, 0, 1));
  return { set: (v) => { high = v; life.redraw(); }, destroy: life.destroy };
}

export default {
  name: 'chairs',
  means: 'Two armchairs in a therapy room: the line of talk goes from one to the other as you move across.',
  range: [16, 34, 46],
  tour: [[290, 150], [110, 160], [230, 120], null],
  mount,
};
