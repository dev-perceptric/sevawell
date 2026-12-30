import { figure } from './figures/index.js';

// Our own line drawings. They play by themselves, and answer the pointer when it arrives.
for (const box of document.querySelectorAll<HTMLElement>('[data-figure]')) {
  figure(box, box.dataset.figure as Parameters<typeof figure>[1]);
}

// The screens in the hero. Arrow keys move between them, as in any set of tabs.
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')];
const show = (tab: HTMLButtonElement) => tabs.forEach((t) => {
  t.setAttribute('aria-selected', String(t === tab));
  t.tabIndex = t === tab ? 0 : -1;
  document.getElementById(t.getAttribute('aria-controls')!)!.hidden = t !== tab;
});
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => show(tab));
  tab.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    show(next);
    next.focus();
  });
});
