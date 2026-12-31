import { figure } from './figures/index.js';
import starts from './tour.json';

// Our own line drawings. They play by themselves, and answer the pointer when it arrives.
for (const box of document.querySelectorAll<HTMLElement>('[data-figure]')) {
  figure(box, box.dataset.figure as Parameters<typeof figure>[1]);
}

// The tour in the hero. The page holds its first picture, and the video plays on top of it.
const player = document.getElementById('tour')!;
const screen = player.querySelector<HTMLElement>('.screen')!;
const toggle = player.querySelector<HTMLButtonElement>('.toggle')!;
const steps = [...player.querySelectorAll<HTMLButtonElement>('[data-step]')];
const bars = steps.map((step) => step.querySelector<HTMLElement>('u')!);
const phone = matchMedia('(max-width: 700px)');
const still = matchMedia('(prefers-reduced-motion: reduce)');

const video = document.createElement('video');
Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto' });
video.setAttribute('aria-hidden', 'true');

/** Whether the visitor wants it playing. It also rests while it is off the screen. */
let wanted = !still.matches;
let seen = false;

const times = () => Object.values(phone.matches ? starts.phone : starts.desktop);
const ends = () => [...times().slice(1), video.duration];

const draw = () => {
  const now = video.currentTime;
  const from = times();
  const to = ends();
  steps.forEach((step, i) => {
    const part = Math.min(1, Math.max(0, (now - from[i]) / (to[i] - from[i]))) || 0;
    bars[i].style.transform = `translateX(${part ? (part - 1) * 100 : -101}%)`;
    const current = now >= from[i] && !(now >= to[i]);
    if (current !== step.hasAttribute('aria-current')) step.toggleAttribute('aria-current', current);
  });
  if (!video.paused) requestAnimationFrame(draw);
};

const play = () => {
  if (wanted && seen) video.play().catch(() => { wanted = false; label(); });
  else video.pause();
  label();
};
const label = () => {
  toggle.classList.toggle('playing', wanted);
  toggle.querySelector('span')!.textContent = wanted ? 'Pause' : 'Play';
};
const load = () => { video.src = phone.matches ? '/tour/phone.mp4' : '/tour/desktop.mp4'; play(); };

video.addEventListener('play', draw);
video.addEventListener('seeked', draw);
video.addEventListener('loadeddata', () => { if (!video.isConnected) screen.append(video); draw(); });
toggle.addEventListener('click', () => { wanted = !wanted; play(); });
steps.forEach((step, i) => step.addEventListener('click', () => {
  // With less motion on, a step shows one picture from near its end and stays there.
  const from = times()[i];
  video.currentTime = still.matches && !wanted ? from + (ends()[i] - from) * (i === steps.length - 1 ? .95 : .62) : from;
  if (!still.matches) wanted = true;
  play();
}));
phone.addEventListener('change', load);
new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; play(); }, { threshold: .2 }).observe(screen);
toggle.hidden = false;
load();
