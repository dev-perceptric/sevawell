/** Angle: a goniometer, the ruler physiotherapists lay along a joint. One arm follows the pointer; the bright arc is the bend. */
import HL from './kernel.js';
import { alive, path } from './parts.js';
const { Cam, circ, clamp, facing, fit, mk, open, poly, prism, proj, put, rad, ringAt, rrect, seg, solid, unproj } = HL;

/** The still arm lies along FIX. At rest the bend is Amara's, 118 degrees. */
const FIX = rad(135), REST = 118, L = 86, W = 8.5, R = 27;
const turn = (ring, a) => { const c = Math.cos(a), s = Math.sin(a); return ring.map((q) => ({ u: q.u * c - q.v * s, v: q.u * s + q.v * c, nu: q.nu * c - q.nv * s, nv: q.nu * s + q.nv * c })); };

function mount(ctx, value) {
  const C = Cam(45, 0.56, 1.72);
  const end = (a, r = L) => [Math.cos(a) * r, Math.sin(a) * r, 0];
  fit(C, [end(FIX), end(FIX - rad(118)), end(FIX - rad(80)), end(FIX - rad(140)), [R, R, 0], [-R, -R, 8]], 200, 160);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  const arm = (el, a, z) => put(el, prism(P, front, turn(rrect(-W, -W, L, W, W, 8), a), turn(rrect(-W + 1.5, -W + 1.5, L - 1.5, W - 1.5, W - 1.5, 8), a), z, z + 3));
  const rule = (a, z) => { let d = ''; for (let r = 34; r < L - 6; r += 6) { const n = [Math.cos(a), Math.sin(a)], w = W - 1.6, i = (r - 34) % 18 ? 3 : 6; d += seg(P(n[0] * r - n[1] * w, n[1] * r + n[0] * w, z), P(n[0] * r - n[1] * (w - i), n[1] * r + n[0] * (w - i), z)); } return d; };
  arm(solid(g), FIX, 0);
  path(g, 'nf lo', rule(FIX, 3));
  put(solid(g), prism(P, front, circ(R, 72), circ(R - 1.8, 72), 3, 6));
  let marks = '';
  for (let k = 0; k < 36; k++) { const a = rad(k * 10); marks += seg(P(Math.cos(a) * 24, Math.sin(a) * 24, 6), P(Math.cos(a) * (k % 3 ? 21.5 : 19), Math.sin(a) * (k % 3 ? 21.5 : 19), 6)); }
  path(g, 'nf', marks);
  const moving = solid(g), scale = path(g, 'nf lo'), bend = path(g, 'nf hi');
  path(g, 'sil', poly(ringAt(P, circ(4.4, 24), 9)));

  let far = value;
  const life = alive(ctx, REST, (x) => {
    const a = FIX - rad(x), pts = [];
    arm(moving, a, 6);
    scale.setAttribute('d', rule(a, 9));
    for (let k = 0; k <= 40; k++) { const q = FIX - rad(x) * (k / 40); pts.push(P(Math.cos(q) * far, Math.sin(q) * far, 6)); }
    bend.setAttribute('d', open(pts));
  }, (p) => {
    const [x, y] = unproj(C, p[0], p[1], 9);
    let d = (FIX - Math.atan2(y, x)) * 180 / Math.PI;
    if (d < -90) d += 360;
    return clamp(d, 40, 150);
  });
  return { set: (v) => { far = v; life.redraw(); }, destroy: life.destroy };
}

export default {
  name: 'angle',
  means: 'A goniometer, the ruler for joints: one arm follows you, and the bright arc is the bend.',
  range: [36, 42, 52],
  tour: [[300, 80], [320, 190], [230, 60], null],
  mount,
};
