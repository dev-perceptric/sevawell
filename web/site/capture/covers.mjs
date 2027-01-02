/**
 * Draws the picture at the top of each blog post, from the recipe in its `cover`:
 *   node web/site/capture/covers.mjs [slug …]
 * Needs Playwright and ffmpeg. The drawings are ours, from src/figures.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { posts } from '../posts/all.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}public/blog-pics/covers`;
const only = process.argv.slice(2);

/** The floor, then the tiles lying on it, and the part of a drawing that is filled in. */
const TINTS = {
  peach: ['#ffeadb', '#ffdcc2', '#ffcaa6'],
  lilac: ['#eeeaf8', '#e1daf3', '#d3c8ee'],
  green: ['#e3f0ea', '#d0e5db', '#bcdacd'],
};

const scene = ({ tint, figures }, seed) => {
  const [floor, tile, accent] = TINTS[tint];
  let n = seed * 7919 + 13;
  const chance = () => (n = (n * 48271) % 2147483647) / 2147483647;
  let tiles = '';
  for (let row = -1; row < 18; row++) for (let col = -1; col < 19; col++) {
    const x = col * 72 + (row % 2) * 36, y = row * 42, from = Math.hypot((x - 600) / 600, (y - 315) / 315);
    if (chance() < 0.1 + from * 0.3) tiles += `<path d="M${x} ${y - 17}l31 17-31 17-31-17z" stroke-width="5" stroke-linejoin="round" fill="${chance() < 0.16 ? accent : tile}" stroke="${chance() < 0.16 ? accent : tile}" opacity="${(0.45 + chance() * 0.55).toFixed(2)}"/>`;
  }
  return `<!doctype html><style>
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:${floor}}
svg.floor{position:absolute;inset:0}
.f{position:absolute;transform:translate(-50%,-50%);--hairline-plate:#fff;--hairline-hi:#10261f;--hairline-edge:#10261f;--hairline-mid:#3f6257;--hairline-lo:#9db2a8;--hairline-stroke:1.15}
.f svg{display:block;width:100%;height:auto;overflow:visible}
.accent{--hairline-plate:${accent}}
.booked{--hl-plate:#ffb98c}
</style><svg class="floor" viewBox="0 0 1200 630">${tiles}</svg>
${figures.map(([name, x, y, width, fill]) => `<div class="f${fill ? ' accent' : ''}" style="left:${x}px;top:${y}px;width:${width}px" data-name="${name}"></div>`).join('')}
<script type="module">import { figure } from '/src/figures/index.js';for (const el of document.querySelectorAll('.f')) figure(el, el.dataset.name);</script>`;
};

const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname;
  const post = posts.findIndex(({ slug }) => path === `/${slug}`);
  if (post >= 0) return response.writeHead(200, { 'content-type': 'text/html' }).end(scene(posts[post].cover, post + 1));
  if (!/^\/src\/figures\/[a-z]+\.js$/.test(path)) return response.writeHead(404).end();
  return response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(root + path.slice(1)));
}).listen(0);

mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'covers-'));
const browser = await chromium.launch();
// Still, so that every drawing is caught at rest.
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
for (const { slug } of posts.filter((post) => !only.length || only.includes(post.slug))) {
  await tab.goto(`http://127.0.0.1:${server.address().port}/${slug}`);
  await tab.waitForTimeout(1800);
  await tab.screenshot({ path: join(dir, `${slug}.png`) });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, `${slug}.png`), '-c:v', 'libwebp', '-quality', '86', join(out, `${slug}.webp`)]);
}
await browser.close();
server.close();
