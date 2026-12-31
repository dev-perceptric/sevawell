import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures/electron';

/**
 * T2 - patient privacy: the app lock, the access record, the gate on outside
 * services and the disk check, with the shipped defaults that the rest of the
 * suite runs without (STENOAI_E2E_CLINICAL=1). Everything here is answered by
 * the main process, so it needs neither a model nor the backend.
 * STENOAI_E2E_DISK_ENCRYPTION stands in for the state of the host's disk.
 */

const PASSCODE = 'a long passcode';
const ENV = { STENOAI_E2E_CLINICAL: '1' };
const LOCK = '[data-lock-screen]';

type Answer = { success: boolean; error?: string; error_code?: string; outsideServices?: boolean };
type StenoWindow = Window & {
  stenoai: Record<string, Record<string, (...args: unknown[]) => Promise<Answer>>>;
};

const call = (page: Page, group: string, method: string, ...args: unknown[]) =>
  page.evaluate(([g, m, a]) => (window as unknown as StenoWindow).stenoai[g as string][m as string](...(a as unknown[])), [group, method, args] as const);

const readRecord = (dir: string) => {
  const folder = path.join(dir, 'access-log');
  return fs.existsSync(folder)
    ? fs.readdirSync(folder).flatMap((f) => fs.readFileSync(path.join(folder, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l).action as string))
    : [];
};

test('a passcode locks the app, also at the next launch, and nothing answers until it is unlocked', async ({ launchApp, userDataDir }) => {
  test.slow(); // two launches
  const first = await launchApp({ env: ENV });
  await first.page.evaluate(() => { window.location.hash = '#/settings?tab=security'; });
  await first.page.locator('[data-settings-tab="security"]').waitFor();
  const dialog = first.page.locator('[data-passcode-dialog]');
  // Without a passcode the app offers one by itself.
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('New passcode', { exact: true }).fill(PASSCODE);
  await dialog.getByLabel('New passcode again').fill('something else');
  await dialog.getByRole('button', { name: 'Save passcode' }).click();
  await expect(dialog.getByRole('alert')).toContainText('different');
  await dialog.getByLabel('New passcode again').fill(PASSCODE);
  await dialog.getByRole('button', { name: 'Save passcode' }).click();
  await expect(dialog).toBeHidden();

  await first.page.getByRole('button', { name: 'Lock now' }).click();
  await expect(first.page.locator(LOCK)).toBeVisible();
  await first.page.keyboard.press('Escape');
  await first.page.keyboard.press('Escape');
  await expect(first.page.locator(LOCK)).toBeVisible();
  expect((await call(first.page, 'meetings', 'list')).error_code).toBe('locked');
  await first.page.getByLabel('Passcode').fill('wrong one');
  await first.page.getByRole('button', { name: 'Unlock' }).click();
  await expect(first.page.locator(LOCK).getByRole('alert')).toContainText('match');
  await first.page.getByLabel('Passcode').fill(PASSCODE);
  await first.page.keyboard.press('Enter');
  await expect(first.page.locator(LOCK)).toBeHidden();
  await first.app.close();

  expect(fs.readFileSync(path.join(userDataDir, 'clinical.json'), 'utf8')).not.toContain(PASSCODE);
  expect(readRecord(userDataDir)).toEqual(['passcode-set', 'locked', 'unlock-failed', 'unlocked']);

  const second = await launchApp({ env: ENV });
  await expect(second.page.locator(LOCK)).toBeVisible();
  expect((await call(second.page, 'meetings', 'list')).error_code).toBe('locked');
  await second.page.getByLabel('Passcode').fill(PASSCODE);
  await second.page.keyboard.press('Enter');
  await expect(second.page.locator(LOCK)).toBeHidden();
});

test('outside services are refused by default, and a confirmed agreement allows them', async ({ launchApp, userDataDir }) => {
  const { page } = await launchApp({ env: { ...ENV, STENOAI_E2E_CONFIRM_OUTSIDE: '1' } });
  expect((await call(page, 'ai', 'setProvider', 'cloud')).error_code).toBe('outside_services_off');
  expect((await call(page, 'clinical', 'setOutsideServices', true)).outsideServices).toBe(true);
  expect((await call(page, 'ai', 'setProvider', 'cloud')).error_code).not.toBe('outside_services_off');
  expect(readRecord(userDataDir)).toEqual(['outside-services-on']);
});

for (const disk of ['off', 'unknown']) {
  test(`recording and importing are refused on a disk whose encryption is ${disk}`, async ({ launchApp, userDataDir }) => {
    const { page } = await launchApp({ env: { ...ENV, STENOAI_E2E_DISK_ENCRYPTION: disk } });
    const answer = await call(page, 'recording', 'start', 'Visit');
    expect(answer.success).toBe(false);
    expect(answer.error).toMatch(/encrypted/);

    const visit = path.join(userDataDir, 'visit.wav');
    fs.writeFileSync(visit, 'RIFF');
    expect((await call(page, 'recording', 'processFile', visit, 'Visit')).error).toMatch(/encrypted/);
    expect(fs.readdirSync(path.join(userDataDir, 'recordings'), { withFileTypes: true }).filter((e) => e.name.endsWith('.wav'))).toEqual([]);
  });
}
