/** Gauge: a blood pressure cuff and its dial. Further right is more pressure: the cuff fills and the needle climbs. */
import HL from './kernel.js';
import { alive, curve, path, tube } from './parts.js';
const { Cam, circ, clamp, facing, fit, mk, open, poly, prism, proj, put, ringAt, run, seg, solid } = HL;

const CUFF = [38, 26], DIAL = [66, 94], R = 30, REST = 0.62;
const move = (ring, [x, y]) => ring.map((q) => ({ ...q, u: q.u + x, v: q.v + y }));

function mount(ctx, value) {
  const C = Cam(45, 0.5, 1.72);
  fit(C, [[0, 26, 0], [80, 26, 0], [38, -14, 52], [38, 66, 0], [DIAL[0] + R, DIAL[1], 0], [DIAL[0], DIAL[1] + R, 0]], 200, 164);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  const cuff = solid(g), hole = path(g, ''), inside = path(g, 'nf lo'), seams = path(g, 'nf lo'), flap = path(g, 'nf');
  path(g, 'sil', poly(tube(curve([[78, 26, 14], [104, 34, 3], [112, 62, 3], [92, 84, 5]]).map((p) => P(...p)), 3.4)));
  const dial = solid(g);
  put(dial, prism(P, front, move(circ(R, 60), DIAL), move(circ(R - 2.4, 60), DIAL), 0, 11));
  path(g, 'nf', poly(ringAt(P, move(circ(R - 5, 60), DIAL), 11)));
  const on = (a, r) => P(DIAL[0] + Math.cos(a) * r, DIAL[1] + Math.sin(a) * r, 11);
  // the scale runs clockwise from the lower left, as it does on a real dial
  const angle = (t) => Math.PI * (0.52 + 1.46 * t);
  let marks = '';
  for (let k = 0; k <= 20; k++) marks += seg(on(angle(k / 20), 22), on(angle(k / 20), k % 5 ? 19.5 : 16));
  path(g, 'nf', marks);
  const needle = path(g, 'nf hi');
  path(g, 'sil', poly(ringAt(P, move(circ(2.6, 20), DIAL), 11)));

  let full = value;
  const life = alive(ctx, REST, (x) => {
    const r = 32 + x * full, ring = move(circ(r, 72), CUFF), top = 46;
    put(cuff, prism(P, front, ring, move(circ(r - 2, 72), CUFF), 0, top));
    const well = move(circ(23 - x * 2, 72), CUFF);
    hole.setAttribute('d', poly(ringAt(P, well, top)));
    inside.setAttribute('d', open(ringAt(P, run(well, (q) => !front(q)), top - 9)));
    seams.setAttribute('d', [13, 33].map((z) => open(ringAt(P, run(ring, front), z))).join(''));
    // the end of the wrap, down the near side
    const a = 1.15, at = (z) => P(CUFF[0] + Math.cos(a) * r, CUFF[1] + Math.sin(a) * r, z);
    flap.setAttribute('d', seg(at(1), at(top)));
    needle.setAttribute('d', seg(on(angle(x) + Math.PI, 6), on(angle(x), 20)));
  }, (p) => clamp((p[0] - 60) / 280, 0.03, 1));
  return { set: (v) => { full = v; life.redraw(); }, destroy: life.destroy };
}

export default {
  name: 'gauge',
  means: 'A blood pressure cuff and dial: move right and the cuff fills while the needle climbs.',
  range: [3, 6, 9],
  tour: [[270, 170], [330, 150], [130, 190], null],
  mount,
};
