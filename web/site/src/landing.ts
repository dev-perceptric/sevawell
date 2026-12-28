import { figure } from './figures/index.js';

// Our own line drawings. They play by themselves, and answer the pointer when it arrives.
for (const box of document.querySelectorAll<HTMLElement>('[data-figure]')) {
  figure(box, box.dataset.figure as Parameters<typeof figure>[1]);
}
