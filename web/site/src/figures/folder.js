/**
 * Folder: a patient folder with the finished note going into it. The pointer
 * draws the note out or slides it home.
 */
import HL from './kernel.js';
import { cross } from './cross.js';
const { Cam, clamp, disposer, facing, fit, mk, pointer, poly, prism, proj, put, register, rings, seg, solid, spring, stepS, unproj } = HL;

const X = 118, Y = 88, OUT = 62, REST = 0.62;

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.78);
  fit(C, [[0, -OUT, 5], [X, -OUT, 5], [0, Y, 0], [X, Y, 0], [0, 0, 14]], 200, 166);
  const P = proj(C), front = facing(C), g = mk('g', {}, svg);
  const slab = (el, x0, y0, x1, y1, r, b, z0, z1) => { const [o, i] = rings(x0, y0, x1, y1, r, b); put(el, prism(P, front, o, i, z0, z1)); };

  // the back cover and its tab, then the note, then the front cover over both
  slab(solid(g), 76, -11, 110, 12, 5, 1.4, 0, 2.4);
  slab(solid(g), 0, 0, X, Y, 7, 1.8, 0, 2.4);
  const sheet = solid(g), lines = [], ROWS = [[11, 30], [20, 74], [28, 66], [36, 72], [48, 24], [57, 70], [65, 58]];
  for (let k = 0; k < ROWS.length; k++) lines.push(mk('path', { class: k === 0 ? 'nf hi' : 'nf' }, g));
  slab(solid(g), 0, 7, X, Y, 7, 1.8, 5, 8);
  const at = (p, z) => P(p[0], p[1], z), plus = cross(X / 2, 50, 17, 6);
  mk('path', { d: poly(plus.map((p) => at(p, 8))), class: '' }, g);
  mk('path', { d: poly(plus.map((p) => at(p, 11))), class: 'sil' }, g);

  const s = spring(REST);
  let drawn = NaN, far = value;
  function draw() {
    if (s.x === drawn) return;
    drawn = s.x;
    const y0 = 9 - s.x * far;
    slab(sheet, 11, y0, X - 11, y0 + 76, 3, 1.1, 2.4, 4);
    // a line that has gone under the cover is not drawn
    ROWS.forEach(([y, len], k) => lines[k].setAttribute('d', y0 + y > 5 ? '' : seg(P(20, y0 + y, 4), P(20 + len, y0 + y, 4))));
  }
  const B = register(stage, (dt) => { const moving = stepS(s, dt); draw(); return moving; });
  bag.add(B.unregister);
  bag.add(pointer(stage, {
    move: (p) => { const [, y] = unproj(C, p[0], p[1], 4); s.t = clamp((44 - y) / 88, 0.12, 1); read.textContent = `out ${Math.round(s.t * 100)}`; B.wake(); },
    leave: () => { s.t = REST; read.textContent = 'rest'; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { far = v; drawn = NaN; B.wake(); }, destroy: bag.dispose };
}

export default {
  name: 'folder',
  means: 'A patient folder: point at the far side to draw the note out, and at the near side to file it.',
  rules: [1, 3, 5, 6],
  range: [44, 66, 74],
  tour: [[276, 96], [200, 150], [130, 226], null],
  mount,
};
