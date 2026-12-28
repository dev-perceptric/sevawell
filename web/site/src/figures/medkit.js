/**
 * Medkit: a first-aid case, a little open. Its lid follows the pointer: up at
 * the top of the stage, shut at the bottom.
 */
import HL from './kernel.js';
import { cross } from './cross.js';
const { Cam, clamp, disposer, facing, fit, hull, mk, open, pointer, poly, prism, proj, put, rad, register, ringAt, rings, rrect, run, solid, spring, stepS } = HL;

const X = 116, Y = 78, H = 34, LID = 14, REST = 11;

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.74);
  fit(C, [[0, 0, 0], [X, 0, 0], [0, Y + 8, 0], [X, Y, 0], [0, 0, H + LID], [X, 0, H + LID], [X, Y * 0.85, H + 52], [0, Y * 0.85, H + 52]], 200, 168);
  const P = proj(C), front = facing(C), g = mk('g', {}, svg);
  const [ring, crease] = rings(0, 0, X, Y, 11, 2.4), inner = rrect(4, 4, X - 4, Y - 4, 8, 6);

  put(solid(g), prism(P, front, ring, crease, 0, H));
  mk('path', { d: poly(ringAt(P, inner, H)), class: '' }, g);
  mk('path', { d: open(ringAt(P, run(inner, (q) => !front(q)), H - 7)), class: 'nf lo' }, g);
  // on the front: the handle and two catches, each lying in the wall
  const wall = (r) => poly(r.map((q) => P(q.u, Y, q.v)));
  const lid = solid(g), rim = mk('path', { class: 'nf lo' }, g), low = mk('path', { class: '' }, g), top = mk('path', { class: 'hi' }, g);
  mk('path', { d: wall(rrect(X / 2 - 20, 9, X / 2 + 20, 23, 6, 6)), class: 'sil' }, g);
  mk('path', { d: wall(rrect(X / 2 - 14, 9, X / 2 + 14, 17, 3.4, 6)), class: '' }, g);
  for (const x of [17, X - 17]) mk('path', { d: wall(rrect(x - 4, 21, x + 4, H - 1, 2, 5)), class: '' }, g);

  const s = spring(REST), plus = cross(X / 2, Y / 2, 21, 7.5);
  let drawn = NaN, most = value;
  function draw() {
    if (s.x === drawn) return;
    drawn = s.x;
    const c = Math.cos(rad(s.x)), n = Math.sin(rad(s.x));
    // a point of the lid, h above its underside, turned about the hinge along the far edge
    const at = (x, y, h) => P(x, y * c - h * n, H + y * n + h * c), on = (r, h) => r.map((q) => at(q.u, q.v, h));
    lid.sil.setAttribute('d', poly(hull([...on(ring, 0), ...on(ring, LID)])));
    lid.cr.setAttribute('d', open(on(run(crease, front), LID)));
    rim.setAttribute('d', open(on(run(ring, front), 3)));
    low.setAttribute('d', poly(plus.map((p) => at(p[0], p[1], LID))));
    top.setAttribute('d', poly(plus.map((p) => at(p[0], p[1], LID + 2.6))));
  }
  const B = register(stage, (dt) => { const moving = stepS(s, dt); draw(); return moving; });
  bag.add(B.unregister);
  bag.add(pointer(stage, {
    move: (p) => { s.t = clamp((250 - p[1]) / 170, 0, 1) * most; read.textContent = s.t < 1 ? 'shut' : `open ${Math.round(s.t)}`; B.wake(); },
    leave: () => { s.t = REST; read.textContent = 'rest'; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { most = v; B.wake(); }, destroy: bag.dispose };
}

export default {
  name: 'medkit',
  means: 'A first-aid case whose lid follows you: up to look inside, down to shut it.',
  rules: [1, 3, 5, 9],
  range: [14, 21, 25],
  tour: [[200, 90], [240, 170], [200, 262], null],
  mount,
};
