/**
 * Records the product tour on the home page from the real demo app, so it can be made again when
 * the app changes. Needs Playwright, ffmpeg and a server with the built site and app:
 *   node web/site/capture/tour.cjs http://localhost:8820 web/site/public/tour
 * It writes a video and a first picture for each width, and the time each step starts to
 * src/tour.json. Add `phone` or `desktop` at the end to record only one.
 */
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [base, out, only] = process.argv.slice(2);
const SIZES = { desktop: { width: 1120, height: 700 }, phone: { width: 390, height: 720 } };

/** The pointer is not part of a page's picture, so the tour draws its own. */
const pointer = (phone) => {
  const style = document.createElement('style');
  style.textContent = `[data-demo-notice],[data-web-demo]{display:none!important}
    #tour-pointer{position:fixed;left:0;top:0;z-index:9999;pointer-events:none;transform:translate(var(--x,60vw),var(--y,60vh))}
    #tour-pointer>*{display:block;transition:transform 160ms cubic-bezier(.23,1,.32,1);transform-origin:${phone ? '50% 50%' : '0 0'}}
    #tour-pointer.down>*{transform:scale(.8)}`;
  const el = document.createElement('div');
  el.id = 'tour-pointer';
  el.innerHTML = phone
    ? '<i style="width:30px;height:30px;margin:-15px;border-radius:50%;background:rgb(16 38 31/.28);border:1.5px solid rgb(255 255 255/.9)"></i>'
    : '<svg width="22" height="26" viewBox="0 0 22 26" style="filter:drop-shadow(0 1px 2px rgb(0 0 0/.3))"><path d="M2 1.5v19l4.8-4.4 3.2 7.4 3.6-1.6-3.2-7.2 6.6-.5z" fill="#10261f" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.append(style, el);
  addEventListener('mousemove', (e) => { el.style.setProperty('--x', `${e.clientX}px`); el.style.setProperty('--y', `${e.clientY}px`); }, true);
  addEventListener('mousedown', () => el.classList.add('down'), true);
  addEventListener('mouseup', () => el.classList.remove('down'), true);
};

/** A time zone where it is about ten in the morning, so the clock in the app fits a clinic's day. */
const morning = () => {
  const ahead = 10 - new Date().getUTCHours();
  return `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
};

async function record(browser, name) {
  const phone = name === 'phone';
  const size = SIZES[name];
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: morning() });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${base}/demo/`);
  await page.waitForTimeout(1500);
  await page.evaluate(pointer, phone);

  let at = { x: size.width * 0.6, y: size.height * 0.62 };
  await page.mouse.move(at.x, at.y);
  const glide = async (locator, dx = 0.5) => {
    const box = await locator.boundingBox();
    const to = { x: box.x + box.width * dx, y: box.y + box.height / 2 };
    const from = at;
    const steps = Math.max(14, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 16));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      await page.mouse.move(from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased);
      await page.waitForTimeout(12);
    }
    at = to;
  };
  const press = async (locator, dx) => {
    await glide(locator, dx);
    await page.waitForTimeout(160);
    await page.mouse.down();
    await page.waitForTimeout(110);
    await page.mouse.up();
  };
  const wait = (ms) => page.waitForTimeout(ms);

  const frames = [];
  let cut = null; // While this is set nothing is kept, and the time that passes is taken out.
  let removed = 0;
  const now = () => Date.now() / 1000 - removed;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-'));
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (cut !== null) return;
    const file = path.join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp - removed });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 96, maxWidth: size.width * 2, maxHeight: size.height * 2 });

  const chapters = {};
  const mark = (id) => { chapters[id] = now(); };
  const button = (label) => page.getByRole('button', { name: label }).first();

  mark('listen');
  await wait(700);
  await press(button('New note'));
  await wait(9200);
  await press(button('Stop recording'));
  mark('note');
  await wait(1500);
  await page.mouse.move(at.x = size.width * 0.5, at.y = size.height * 0.55);
  for (let i = 0; i < 34; i += 1) { await page.mouse.wheel(0, 7); await wait(20); }
  await wait(2600);
  for (let i = 0; i < 30; i += 1) { await page.mouse.wheel(0, -9); await wait(12); }
  mark('patient');
  await wait(200);
  await press(page.getByTestId('note-view-menu-trigger'));
  await wait(650);
  await press(page.getByText('Patient Instructions').first());
  await wait(900);
  await page.mouse.move(at.x = size.width * 0.5, at.y = size.height * 0.55);
  for (let i = 0; i < 34; i += 1) { await page.mouse.wheel(0, 7); await wait(20); }
  await wait(2500);
  for (let i = 0; i < 30; i += 1) { await page.mouse.wheel(0, -9); await wait(12); }
  mark('share');
  await press(page.getByRole('button', { name: 'Share', exact: true }));
  await wait(900);
  await press(page.getByRole('button', { name: /Copy notes/ }), 0.3);
  await wait(1500);
  mark('ask');
  if (phone) {
    // The menu covers half of a phone, so the tour cuts straight to the chat.
    cut = Date.now() / 1000;
    await page.evaluate(() => { location.hash = '#/chat'; });
    await wait(900);
    removed += Date.now() / 1000 - cut;
    cut = null;
    await page.mouse.move(at.x += 1, at.y);
  } else {
    await press(button(/^Chat$/), 0.3);
  }
  await wait(700);
  const box = page.locator('.glass-input-wrapper input').first();
  await press(box, 0.3);
  await box.pressSequentially('How is Amara’s knee?', { delay: 55 });
  await wait(250);
  await page.keyboard.press('Enter');
  await wait(4800);
  await cdp.send('Page.stopScreencast');
  const end = now();
  await context.close();

  // A frame arrives only when something changes, so each one stays up until the next.
  const start = chapters.listen;
  const kept = frames.filter((f, i) => f.at >= start || (frames[i + 1]?.at ?? Infinity) > start);
  const lines = kept.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (kept[i + 1]?.at ?? end) - Math.max(f.at, start)).toFixed(4)}`);
  fs.writeFileSync(path.join(dir, 'list.txt'), `${lines.join('\n')}\nfile '${kept.at(-1).file}'\n`);
  const video = path.join(out, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
    '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-tune', 'animation', '-g', '60',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', video]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', path.join(out, `${name}.webp`)]);
  fs.rmSync(dir, { recursive: true });
  return Object.fromEntries(Object.entries(chapters).map(([id, t]) => [id, Number((t - start).toFixed(2))]));
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  // Without this flag the recording is half as sharp.
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=2'] });
  const names = only ? [only] : Object.keys(SIZES);
  const made = {};
  for (const name of names) made[name] = await record(browser, name);
  await browser.close();
  const file = path.join(__dirname, '../src/tour.json');
  const starts = { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...made };
  fs.writeFileSync(file, `${JSON.stringify(starts, null, 2)}\n`);
})();
