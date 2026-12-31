import HL from './kernel.js';
const { mk, disposer, pointer, register, spring, stepS } = HL;

/** A line of screen points as an outline r wide on each side: a tube, a cable or a shackle. */
export function tube(c, r) {
  const side = (s) => c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * r * s, p[1] + ((b[0] - a[0]) / l) * r * s];
  });
  return side(1).concat(side(-1).reverse());
}

/** A smooth curve through points of any size, as many short steps. */
export function curve(p, n = 14) {
  const out = [], at = (i) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push(b.map((_, m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3)));
  }
  out.push(p[p.length - 1]);
  return out;
}

/** The life of a figure with one moving number: draw(x) paints it, aim(point) says where it should go. */
export function alive({ stage, svg, read }, rest, draw, aim) {
  const bag = disposer(), s = spring(rest);
  let drawn = NaN;
  const B = register(stage, (dt) => {
    const moving = stepS(s, dt);
    if (s.x !== drawn) draw(drawn = s.x);
    return moving;
  });
  const go = (t) => { s.t = t; read.textContent = String(Math.round(t * 100) / 100); B.wake(); };
  bag.add(B.unregister);
  bag.add(pointer(stage, { move: (p) => go(aim(p)), leave: () => go(rest) }));
  bag.add(() => svg.replaceChildren());
  return { redraw: () => { drawn = NaN; B.wake(); }, destroy: bag.dispose };
}

/** A new path in g. */
export const path = (g, cls, d) => mk('path', d ? { class: cls, d } : { class: cls }, g);
