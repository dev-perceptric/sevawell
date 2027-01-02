import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';

const PASSWORD = 'correct horse battery';

async function join(page, email) {
  await page.goto('/app/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill('Ana Ruiz');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Invite code').fill('open sesame');
  await page.getByRole('checkbox').check();
  await page.locator('form button[type=submit]').click();
  await expect(page.getByRole('button', { name: 'Start recording' })).toBeVisible();
}

async function signIn(page, email) {
  await page.goto('/app/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const notes = (page) => page.evaluate(async () => (await (await fetch('/api/records/note?full=true')).json()).records.map((r) => r.body));
const kept = (page) => page.evaluate(async () => {
  // Opening it would make an empty one, before the app does.
  if (!(await indexedDB.databases()).some((d) => d.name === 'sevawell-recordings')) return { recordings: 0, parts: 0 };
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('sevawell-recordings');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const all = (store) => new Promise((resolve) => { db.transaction(store).objectStore(store).getAll().onsuccess = (event) => resolve(event.target.result); });
  const [recordings, parts] = [await all('recordings'), await all('parts')];
  db.close();
  const text = (buffer) => new TextDecoder('latin1').decode(buffer);
  return { recordings: recordings.length, parts: parts.length, readable: text(recordings[0]?.data).includes('name') || text(parts[0]?.data).includes('webm') };
});

/** The six digits an authenticator app would show. */
function appCode(secret, later = 0) {
  const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + later));
  const sum = createHmac('sha1', key).update(count).digest();
  return String((sum.readUInt32BE(sum[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('a visit is recorded, written, checked, signed and still there later', async ({ page }) => {
  await join(page, 'visit@example.com');
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect.poll(async () => (await kept(page)).parts).toBeGreaterThan(1);
  expect((await kept(page)).readable).toBe(false);
  await page.getByRole('button', { name: /^Stop/ }).first().click();

  const detail = page.getByTestId('meeting-detail');
  await expect(detail.getByText('Practice on four nights.')).toBeVisible();
  await expect.poll(() => kept(page)).toMatchObject({ recordings: 0, parts: 0 });

  await page.getByRole('button', { name: 'Share', exact: true }).first().click();
  await page.getByRole('button', { name: 'Check against the transcript' }).click();
  await expect(page.getByTestId('web-note-check')).toContainText('How often they practised isn’t in the plan.');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Sign this note' }).click();
  await page.getByLabel('Sign as').fill('Ana Ruiz, PT');
  await page.getByRole('button', { name: 'Sign', exact: true }).click();
  const signature = page.getByTestId('web-signature');
  await expect(signature).toContainText('Signed by Ana Ruiz, PT');
  await expect(detail.locator('[contenteditable=true]').filter({ hasText: 'four nights' })).toHaveCount(0);
  await signature.getByRole('button', { name: 'Add an addendum' }).click();
  await page.getByRole('textbox', { name: 'Addendum' }).fill('Called on Friday.');
  await page.getByRole('dialog').getByRole('button', { name: 'Add an addendum' }).click();
  await expect(signature).toContainText('Called on Friday.');

  await page.reload();
  await expect(signature).toContainText('Called on Friday.');
  await expect(signature).toContainText(`on ${new Date().toLocaleString('en-US', { dateStyle: 'long' })}`);
  await expect(signature).not.toContainText('Invalid');
  const [note] = await notes(page);
  expect(note.reports[0]).toMatchObject({ signed: { name: 'Ana Ruiz, PT' }, addenda: [{ text: 'Called on Friday.' }] });
});

test('a recording survives a window that crashes', async ({ page, context }) => {
  await join(page, 'crash@example.com');
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect.poll(async () => (await kept(page)).parts).toBeGreaterThan(2);
  await page.close({ runBeforeUnload: false });

  const again = await context.newPage();
  await again.goto('/app/');
  await expect.poll(async () => (await notes(again))[0]?.transcript).toContain('Four nights.');
  await expect.poll(() => kept(again)).toMatchObject({ recordings: 0, parts: 0 });
  await expect(again.getByText('Practice review').first()).toBeVisible();
});

test('a second sign-in step', async ({ page, context }) => {
  await join(page, 'second@example.com');
  await page.goto('/app/#/settings');
  await page.getByRole('button', { name: 'Turn on' }).click();
  const secret = (await page.getByTestId('web-second-secret').textContent()).replace(/\s/g, '');
  await page.getByLabel('Code from your app').fill(appCode(secret));
  await page.getByRole('button', { name: 'Turn on' }).click();
  const spare = await page.getByTestId('web-spare-codes').getByRole('listitem').allTextContents();
  expect(spare).toHaveLength(8);

  await context.clearCookies();
  await signIn(page, 'second@example.com');
  await expect(page.getByRole('heading', { name: 'One more step' })).toBeVisible();
  await page.getByLabel('Code from your app').fill('000000');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Code from your app').fill(spare[0]);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Start recording' }).or(page.getByRole('heading', { name: 'Your account' }))).toBeVisible();
});
