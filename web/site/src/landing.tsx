import { createRoot } from 'react-dom/client';
import { figure } from './figures/index.js';
import { Showcase } from './Showcase';

createRoot(document.getElementById('showcase')!).render(<Showcase />);

// Our own line drawings. They play by themselves, and answer the pointer when it arrives.
for (const box of document.querySelectorAll<HTMLElement>('[data-figure]')) {
  figure(box, box.dataset.figure as Parameters<typeof figure>[1]);
}

// Anything marked data-play starts its animation once, when it comes into view.
const player = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (isIntersecting) { target.classList.add('seen'); player.unobserve(target); }
  }
}, { threshold: .3, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('[data-play]').forEach((el) => player.observe(el));

// The five formats: the one in the middle of the screen is lit, and its page is on top.
const pages = [...document.querySelectorAll<HTMLElement>('.pages > *')];
const light = (row: Element) => {
  row.parentElement!.querySelectorAll('.lit').forEach((el) => el.classList.remove('lit'));
  row.classList.add('lit');
  pages.forEach((page) => page.classList.toggle('top-page', page.dataset.page === (row as HTMLElement).dataset.format));
};
const middle = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && light(e.target)), { rootMargin: '-46% 0px -46% 0px' });
document.querySelectorAll('[data-format]').forEach((row) => middle.observe(row));
