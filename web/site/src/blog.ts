import { figure } from './figures/index.js';

for (const box of document.querySelectorAll<HTMLElement>('[data-figure]')) figure(box, box.dataset.figure as Parameters<typeof figure>[1]);

// The contents list: open beside the article, closed above it, and it marks where you are.
const contents = document.querySelector<HTMLDetailsElement>('.jump details');
if (contents) {
  const beside = matchMedia('(min-width: 1001px)');
  const fit = () => { contents.open = beside.matches; };
  beside.addEventListener('change', fit);
  fit();
  contents.addEventListener('click', (event) => { if (!beside.matches && (event.target as Element).closest('a')) contents.open = false; });

  const links = [...contents.querySelectorAll<HTMLAnchorElement>('a')];
  const places = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1)))!);
  let waiting = false;
  const mark = () => {
    waiting = false;
    const passed = places.filter((place) => place.getBoundingClientRect().top < 140).length;
    links.forEach((link, at) => {
      const here = at === Math.max(0, passed - 1);
      if (here === link.hasAttribute('aria-current')) return;
      link.toggleAttribute('aria-current', here);
      const box = contents.parentElement!;
      if (here && beside.matches) box.scrollTop = link.offsetTop - box.clientHeight / 2;
    });
  };
  addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(mark); } }, { passive: true });
  mark();
}

// The list of guides: a topic and a few words narrow it down.
const browse = document.querySelector<HTMLElement>('.browse');
if (browse) {
  const search = browse.querySelector('input')!;
  const buttons = [...browse.querySelectorAll<HTMLButtonElement>('.filters button')];
  const guides = [...browse.querySelectorAll<HTMLElement>('[data-words]')];
  let topic = '';
  const show = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let found = 0;
    for (const guide of guides) {
      const fits = (!topic || guide.dataset.topic === topic) && words.every((word) => guide.dataset.words!.includes(word));
      guide.hidden = !fits;
      if (fits) found += 1;
    }
    browse.querySelector('[data-count]')!.textContent = `${found} ${found === 1 ? 'guide' : 'guides'}`;
    browse.querySelector<HTMLElement>('.none')!.hidden = found > 0;
  };
  search.addEventListener('input', show);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      topic = button.dataset.topic!;
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      show();
    });
  }
}
