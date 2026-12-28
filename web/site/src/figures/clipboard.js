/**
 * Clipboard: a note on a board, and the pen that is writing it. The pointer
 * sets how far down the page the pen has got; the line it is on is bright.
 */
import HL from './kernel.js';
const { Cam, circ, clamp, disposer, facing, fit, hull, mk, open, pointer, poly, prism, proj, put, register, ringAt, rings, rrect, run, seg, solid, spring, stepS, unproj } = HL;

const X = 92, Y = 122, LEFT = 14;
/** [where down the page, how long, whether it is a heading] */
const LINES = [[30, 26, 1], [39, 62, 0], [47, 52, 0], [60, 20, 1], [69, 64, 0], [77, 58, 0], [85, 40, 0], [98, 16, 1], [107, 56, 0]];
const REST = 5.62;

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.86);
  fit(C, [[0, 0, 0], [X, 0, 0], [0, Y, 0], [X, Y, 0], [50, 0, 34], [70, 24, 50]], 200, 170);
  const P = proj(C), front = facing(C), g = mk('g', {}, svg);
  const slab = (x0, y0, x1, y1, r, b, z0, z1) => { const [o, i] = rings(x0, y0, x1, y1, r, b); put(solid(g), prism(P, front, o, i, z0, z1)); };

  slab(0, 0, X, Y, 9, 2, 0, 5);
  slab(7, 13, X - 7, Y - 6, 3, 1.2, 5, 6.4);
  const Z = 6.4, faint = [], ink = [];
  for (const [y, len] of LINES) {
    faint.push(mk('path', { d: seg(P(LEFT, y, Z), P(LEFT + len, y, Z)), class: 'nf lo' }, g));
    ink.push(mk('path', { class: 'nf sil' }, g));
  }
  // the clip: a wide jaw, and the bent lever that opens it
  slab(X / 2 - 21, 5, X / 2 + 21, 19, 4, 1.4, 6.4, 11);
  const arch = (r) => { const p = []; for (let k = 0; k <= 24; k++) { const a = Math.PI * (k / 24); p.push(P(X / 2 - Math.cos(a) * r, 10, 11 + Math.sin(a) * r * 1.25)); } return p; };
  mk('path', { d: poly([...arch(14), ...arch(9.5).reverse()]), class: 'sil' }, g);

  const pen = mk('g', {}, g), body = mk('path', { class: 'sil' }, pen), nib = mk('path', { class: 'sil' }, pen), cap = mk('path', { class: 'nf lo' }, pen);
  const s = spring(REST), D = [0.52, -0.3, 0.8];
  let drawn = NaN, lean = value;
  function draw() {
    if (s.x === drawn) return;
    drawn = s.x;
    const at = clamp(Math.floor(s.x), 0, LINES.length - 1), part = clamp(s.x - at, 0.02, 1);
    LINES.forEach(([y, len], i) => {
      const t = i < at ? 1 : i === at ? part : 0;
      ink[i].setAttribute('d', t ? seg(P(LEFT, y, Z), P(LEFT + len * t, y, Z)) : '');
      ink[i].classList.toggle('hi', i === at);
    });
    const [y, len] = LINES[at], tip = [LEFT + len * part, y, Z];
    // a round pen: at distance d along it, a circle on the screen
    const ball = (d, r) => { const q = P(tip[0] + D[0] * d, tip[1] + D[1] * d * lean, tip[2] + D[2] * d); return circ(r, 20).map((c) => [q[0] + c.u, q[1] + c.v]); };
    nib.setAttribute('d', poly(hull([...ball(0, 0.4), ...ball(11, 4.6)])));
    body.setAttribute('d', poly(hull([...ball(12, 5), ...ball(62, 5)])));
    const mid = P(tip[0] + D[0] * 48, tip[1] + D[1] * 48 * lean, tip[2] + D[2] * 48), low = P(tip[0], tip[1], tip[2]);
    const ang = Math.atan2(mid[1] - low[1], mid[0] - low[0]);
    cap.setAttribute('d', seg([mid[0] - Math.sin(ang) * 5, mid[1] + Math.cos(ang) * 5], [mid[0] + Math.sin(ang) * 5, mid[1] - Math.cos(ang) * 5]));
  }
  const B = register(stage, (dt) => { const moving = stepS(s, dt); draw(); return moving; });
  bag.add(B.unregister);
  function aim(p) {
    if (!p) { s.t = REST; read.textContent = 'rest'; B.wake(); return; }
    const [x, y] = unproj(C, p[0], p[1], Z);
    let i = 0;
    LINES.forEach((l, k) => { if (Math.abs(l[0] - y) < Math.abs(LINES[i][0] - y)) i = k; });
    s.t = i + clamp((x - LEFT) / LINES[i][1], 0.05, 0.98);
    read.textContent = `line ${i + 1}`;
    B.wake();
  }
  bag.add(pointer(stage, { move: aim, leave: () => aim(null) }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { lean = v; drawn = NaN; B.wake(); }, destroy: bag.dispose };
}

export default {
  name: 'clipboard',
  means: 'A clinical note on a clipboard: the pen writes as far down the page as you point.',
  rules: [1, 4, 5, 8],
  range: [0.4, 1, 1.8],
  tour: [[200, 120], [226, 178], [150, 214], null],
  mount,
};
