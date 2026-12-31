/** Blocks: the letter blocks of a speech session. Point higher to lift the top one, the sound being practised. */
import HL from './kernel.js';
import { alive, path } from './parts.js';
const { Cam, clamp, facing, fit, mk, prism, proj, put, rings, solid, open } = HL;

const N = 44, REST = 5;
const bow = (cx, cy, rx, ry, a0, a1) => Array.from({ length: 15 }, (_, k) => { const a = (a0 + (a1 - a0) * (k / 14)) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
/** Letters as strokes in a box 20 wide and 26 high, from the lower left. */
const LETTERS = {
  R: [[[2, 0], [2, 26], [10, 26], ...bow(10, 19.5, 8, 6.5, 90, -90), [2, 13]], [[10, 13], [18, 0]]],
  S: [[...bow(10, 19.5, 7.5, 6.5, 20, 270), ...bow(10, 6.5, 8, 6.5, 90, -160)]],
  L: [[[3, 26], [3, 0], [17, 0]]],
  A: [[[1, 0], [10, 26], [19, 0]], [[4.6, 9], [15.4, 9]]],
  O: [bow(10, 13, 9, 13, 0, 360)],
  K: [[[3, 0], [3, 26]], [[17, 26], [3, 11]], [[8, 16], [18, 0]]],
};

function mount(ctx, value) {
  const C = Cam(45, 0.5, 1.72);
  fit(C, [[0, N + 4, 0], [N + 4, 0, 0], [N, 2 * N + 4, 0], [2 * N + 4, N, 0], [20, 20, 2 * N + 26]], 200, 166);
  const P = proj(C), front = facing(C), g = mk('g', {}, ctx.svg);
  const block = (left, right, cls) => {
    const el = solid(g), a = path(g, cls), b = path(g, 'nf');
    return (x, y, z) => {
      const [o, i] = rings(x, y, x + N, y + N, 5, 2);
      put(el, prism(P, front, o, i, z, z + N));
      // one letter on each side that can be seen
      a.setAttribute('d', LETTERS[left].map((s) => open(s.map(([u, v]) => P(x + 12 + u, y + N, z + 9 + v)))).join(''));
      b.setAttribute('d', LETTERS[right].map((s) => open(s.map(([u, v]) => P(x + N, y + N - 12 - u, z + 9 + v)))).join(''));
    };
  };
  block('S', 'O', 'nf')(N + 4, 0, 0);
  block('L', 'K', 'nf')(0, N + 4, 0);
  const top = block('R', 'A', 'nf hi');

  let high = value;
  const life = alive(ctx, REST, (x) => top(N / 2 + 2, N / 2 + 2, N + x), (p) => clamp((210 - p[1]) / 130, 0, 1) * high);
  return { set: (v) => { high = v; }, destroy: life.destroy };
}

export default {
  name: 'blocks',
  means: 'Letter blocks from a speech session: point higher to lift the R, the sound being practised.',
  range: [14, 24, 30],
  tour: [[200, 80], [240, 150], [190, 230], null],
  mount,
};
