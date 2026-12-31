/**
 * Takes the pictures of the app further down the home page: a transcript and a note for each kind
 * of care, and the screens around them. Needs Playwright, ffmpeg and pdftoppm:
 *   node web/site/capture/screens.cjs http://localhost:8820 web/site/public/app-shots
 */
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [base, out] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screens-'));

/** Who to open, and a few words of the line in the transcript that the picture is about. */
const CARE = {
  primary: ['Daniel R., blood', 'I would like to go from 5'],
  physio: ['Amara O., knee', 'Let us measure the bend'],
  mental: ['Priya S., therapy', 'I used the thought record'],
  speech: ['Maya, age 7', 'That is sixteen out of twenty'],
};

/** The notes that are printed, by the name of their picture. */
const PAPERS = {
  pdf: 'Daniel R., blood',
  'paper-assessment': 'George M., new patient',
  'paper-progress': 'Priya S., therapy',
  'paper-referral': 'Helen T., shoulder',
};

/** A time zone where it is about ten in the morning, so the clock in the app fits a clinic's day. */
const morning = () => {
  const ahead = 10 - new Date().getUTCHours();
  return `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
};

(async () => {
  const browser = await chromium.launch();
  const open = async (width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce', timezoneId: morning() });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(`${base}/demo/`);
    await page.addStyleTag({ content: '[data-demo-notice],[data-web-demo]{display:none!important}' });
    await page.waitForTimeout(1500);
    return page;
  };
  const keep = async (page, name, options) => {
    const png = path.join(dir, `${name}.png`);
    await page.screenshot({ path: png, ...options });
    webp(png, name);
  };
  const webp = (png, name, filter = []) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, ...filter, '-c:v', 'libwebp', '-quality', '84', path.join(out, `${name}.webp`)]);

  const care = Object.entries(CARE).flatMap(([name, visit]) => [[name, 600, 540, visit], [`${name}-phone`, 380, 660, visit]]).map(([name, width, height, [who, line]]) => async () => {
    const page = await open(width, 1400);
    const hide = page.getByRole('button', { name: 'Hide sidebar' });
    if (await hide.count()) await hide.first().click();
    await page.getByText(who).first().click();
    await page.waitForTimeout(900);
    const top = (await page.getByTestId('note-view-menu-trigger').boundingBox()).y - 24;
    await keep(page, `${name}-note`, { clip: { x: 0, y: top, width, height } });
    await page.locator('button:has(svg.lucide-chevron-up)').last().click();
    await page.waitForTimeout(900);
    await page.getByText(line).last().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    // The panel lets the note show through it a little. Behind it, plain white is easier to read.
    const panel = page.locator('.mv-transcript.open');
    await panel.evaluate((el) => { el.style.background = '#fff'; });
    await page.waitForTimeout(300);
    const box = await panel.boundingBox();
    await keep(page, `${name}-said`, { clip: { ...box, height: Math.round(box.height - 49) } });
  });

  const rest = [
    async () => {
      const page = await open(1000, 900);
      await page.getByText('Daniel R., blood').first().click();
      await page.waitForTimeout(900);
      await page.locator('button:has(svg.lucide-chevron-up)').last().click();
      await page.waitForTimeout(900);
      const panel = page.locator('.mv-transcript.open');
      await panel.evaluate((el) => { el.style.background = '#fff'; });
      await page.waitForTimeout(300);
      await keep(page, 'transcript-close', { clip: await panel.boundingBox() });
    },
    async () => {
      const page = await open(1000, 640);
      await keep(page, 'day');
    },
    async () => {
      const page = await open(1000, 640);
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(400);
      await page.keyboard.type('week');
      await page.waitForTimeout(900);
      const box = await page.getByRole('dialog').first().boundingBox();
      await keep(page, 'search', { clip: box });
    },
    async () => {
      const page = await open(600, 700);
      const hide = page.getByRole('button', { name: 'Hide sidebar' });
      if (await hide.count()) await hide.first().click();
      await page.getByRole('button', { name: 'New note' }).first().click();
      await page.waitForTimeout(1500);
      const pad = page.locator('textarea, [contenteditable=true]').first();
      await pad.focus();
      await page.keyboard.type('Swab sent to the lab.\nCall Nora tomorrow with the result.');
      await pad.evaluate((el) => el.blur());
      await page.waitForTimeout(6500);
      await keep(page, 'own-notes');
    },
    ...Object.entries(PAPERS).map(([name, who]) => async () => {
      const page = await open(1000, 900);
      await page.getByText(who).first().click();
      await page.waitForTimeout(900);
      await page.evaluate(() => {
        const append = document.body.append.bind(document.body);
        document.body.append = (...nodes) => {
          append(...nodes);
          for (const n of nodes) if (n.tagName === 'IFRAME') n.contentWindow.print = () => {};
        };
      });
      await page.getByRole('button', { name: 'Share', exact: true }).click();
      await page.getByRole('button', { name: /Save notes as PDF/ }).click();
      await page.waitForTimeout(1200);
      const html = await page.evaluate(() => document.querySelector('iframe[data-print]').contentDocument.documentElement.outerHTML);
      const print = await page.context().newPage();
      await print.route('**/__pdf', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html>${html}` }));
      await print.goto(`${base}/__pdf`);
      await print.waitForTimeout(700);
      const pdf = path.join(dir, `${name}.pdf`);
      await print.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
      execFileSync('pdftoppm', ['-png', '-r', '144', '-f', '1', '-l', '1', '-singlefile', pdf, path.join(dir, name)]);
      webp(path.join(dir, `${name}.png`), name);
    }),
  ];
  for (const [name, width, height] of [['templates-2240', 1120, 700], ['templates-phone', 390, 700]]) {
    rest.push(async () => {
      const page = await open(width, height);
      await page.evaluate(() => { location.hash = '#/cookbooks'; });
      const dismiss = page.getByRole('button', { name: 'Dismiss' });
      await dismiss.click();
      await dismiss.waitFor({ state: 'detached' });
      await page.waitForTimeout(900);
      await keep(page, name);
      if (width > 1000) webp(path.join(dir, `${name}.png`), 'templates-1120', ['-vf', 'scale=1120:-1:flags=lanczos']);
    });
  }
  // The picture people see when the page is shared.
  rest.push(async () => {
    const page = await open(1200, 630);
    await page.getByText('Daniel R., blood').first().click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(out, 'share.jpg'), type: 'jpeg', quality: 88 });
  });
  const results = await Promise.allSettled([...care, ...rest].map((job) => job()));
  await browser.close();
  fs.rmSync(dir, { recursive: true });
  const failed = results.filter((r) => r.status === 'rejected');
  failed.forEach((r) => console.error(r.reason.message));
  process.exitCode = failed.length ? 1 : 0;
})();
