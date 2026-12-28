import HL from './kernel.js';
import stethoscope from './stethoscope.js';
import clipboard from './clipboard.js';
import folder from './folder.js';
import medkit from './medkit.js';

const figures = { stethoscope, clipboard, folder, medkit };

/** Puts one of our figures in an element. It plays by itself until a pointer arrives. Returns the call that removes it. */
export function figure(el, name) {
  const { means, range, tour, mount } = figures[name];
  HL.inject(document);
  el.setAttribute('data-hairline', name);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', means);
  const svg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, el);
  const lap = HL.tour(el, tour);
  const drawing = mount({ stage: el, svg, read: { textContent: null } }, range[1]);
  return () => { lap.stop(); drawing.destroy(); svg.remove(); };
}
