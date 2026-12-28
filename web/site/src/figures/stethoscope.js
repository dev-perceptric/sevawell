/**
 * Stethoscope: laid on a table. The nearer the pointer is to the chest piece,
 * the further the sound (the bright line) runs up the tube towards the ears.
 */
import HL from './kernel.js';
const { Cam, circ, clamp, disposer, facing, fit, mk, open, pointer, poly, prism, proj, put, register, ringAt, solid, spring, stepS, unproj } = HL;

const Q = Math.SQRT1_2;
/** From (right, towards the viewer) on the table to the world's x and y, and back. */
const W = (a, b) => [(b + a) * Q, (b - a) * Q];
const back = ([x, y]) => [(x - y) * Q, (x + y) * Q];
const CHEST = [-46, 40], REST = 0.42;

/** A smooth curve through the points, as many short steps. */
function curve(p) {
  const out = [], at = (i) => p[clamp(i, 0, p.length - 1)];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 16; k++) {
    const t = k / 16, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)));
  }
  out.push(p[p.length - 1]);
  return out;
}
/** The curve as a strip r wide on each side. */
function strip(c, r) {
  const side = (s) => c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * r * s, p[1] + ((b[0] - a[0]) / l) * r * s];
  });
  return side(1).concat(side(-1).reverse());
}

const TUBE = curve([[-30, 52], [-4, 84], [42, 86], [80, 48], [76, 4], [48, -22]]);
const EARS = [
  curve([[48, -22], [30, -26], [-8, -22], [-42, -40], [-56, -62]]),
  curve([[48, -22], [44, -42], [40, -78], [6, -98], [-22, -96]]),
];

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.8);
  const pts = [...TUBE, ...EARS[0], ...EARS[1], [-74, 40]].map((p) => [...W(p[0], p[1]), 0]);
  fit(C, [...pts, [...W(-46, 40), 24]], 200, 162);
  const P = proj(C), front = facing(C), g = mk('g', {}, svg);
  const flat = (c, z) => c.map((p) => { const [x, y] = W(p[0], p[1]); return P(x, y, z); });
  const disc = (at, r, z0, z1, b) => {
    const [x, y] = W(at[0], at[1]), ring = (q) => circ(q, 48).map((s) => ({ ...s, u: s.u + x, v: s.v + y }));
    return prism(P, front, ring(r), ring(r - b), z0, z1);
  };

  for (const e of EARS) mk('path', { d: poly(flat(strip(e, 1.9), 3)), class: 'sil' }, g);
  mk('path', { d: poly(flat(strip(TUBE, 3.6), 3)), class: 'sil' }, g);
  const heard = [TUBE, ...EARS].map(() => mk('path', { class: 'nf hi' }, g));
  // the ear tips and the joint sit over the line
  EARS.forEach((e) => put(solid(g), disc(e[e.length - 1], 6, 0, 7, 1.8)));
  put(solid(g), disc([48, -22], 6.5, 0, 6, 1.6));
  const base = solid(g), bell = solid(g), face = mk('path', { class: 'nf lo' }, g);
  put(base, disc(CHEST, 27, 0, 8, 2));

  const s = spring(REST);
  let reach = value, drawn = NaN;
  function draw() {
    if (s.x === drawn) return;
    drawn = s.x;
    const lift = 9 + 9 * (1 - s.x), n = clamp(s.x, 0, 1) * 1.7;
    put(bell, disc(CHEST, 19, 8, 8 + lift, 1.6));
    const [x, y] = W(CHEST[0], CHEST[1]);
    face.setAttribute('d', poly(ringAt(P, circ(10, 40).map((q) => ({ ...q, u: q.u + x, v: q.v + y })), 8 + lift)));
    const part = (c, t) => (t <= 0 ? '' : open(flat(c.slice(0, Math.max(2, Math.ceil(c.length * Math.min(1, t)))), 3)));
    heard[0].setAttribute('d', part(TUBE, n));
    heard[1].setAttribute('d', part(EARS[0], (n - 1) / 0.6));
    heard[2].setAttribute('d', part(EARS[1], (n - 1) / 0.6));
  }
  const B = register(stage, (dt) => { const moving = stepS(s, dt); draw(); return moving; });
  bag.add(B.unregister);
  let over = null;
  function aim() {
    s.t = over ? clamp(1.12 - Math.hypot(over[0] - CHEST[0], over[1] - CHEST[1]) / reach, 0.06, 1) : REST;
    read.textContent = over ? `heard ${Math.round(s.t * 100)}` : 'rest';
    B.wake();
  }
  bag.add(pointer(stage, { move: (p) => { over = back(unproj(C, p[0], p[1], 0)); aim(); }, leave: () => { over = null; aim(); } }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { reach = v; if (over) aim(); }, destroy: bag.dispose };
}

export default {
  name: 'stethoscope',
  means: 'A stethoscope: the closer you hold to the chest piece, the further the sound runs towards the ears.',
  rules: [3, 5, 8, 9],
  range: [90, 150, 230],
  tour: [[300, 120], [200, 210], [112, 196], null],
  mount,
};
