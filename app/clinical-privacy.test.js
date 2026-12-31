'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createClinicalStore } = require('./clinical-store');
const { createAccessLog } = require('./access-log');
const { diskEncryption, isCloudFolder } = require('./disk-encryption');
const { guardIpc, createLock, registerClinicalIpc, WHILE_LOCKED, SAVES_WHILE_LOCKED, RETURNS_NOTES, EVENTS_REFUSED_WHILE_LOCKED, OUTSIDE, RECORDED } = require('./clinical-ipc');
const { spawn, setBackendEnvOverride, LOCAL_ONLY_ENV } = require('./backend-cli');

const NOTE = '/data/output/Jane Doe_summary.md';

function setup(t, { confirm = true, touchId = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clinical-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let time = Date.parse('2026-12-31T12:00:00Z');
  const store = createClinicalStore({ dir, now: () => time });
  const log = createAccessLog({ dir: path.join(dir, 'access-log'), key: store.logKey, user: 'clinician', now: () => new Date(time) });
  const handlers = {};
  const events = {};
  const ipcMain = { handle: (c, fn) => { handlers[c] = fn; }, on: (c, fn) => { events[c] = fn; } };
  const lock = createLock({ store: () => store, accessLog: () => log });
  guardIpc({ ipcMain, isLocked: lock.isLocked, outsideAllowed: () => store.get().outsideServices, accessLog: () => log });
  registerClinicalIpc({
    ipcMain, store: () => store, lock, accessLog: () => log, touchId,
    storageSafety: async () => ({ disk: 'on', cloudFolder: false }), confirmOutsideServices: async () => confirm,
  });
  const sent = [];
  const event = { sender: { isDestroyed: () => false, send: (...a) => sent.push(a) } };
  return {
    dir, store, log, lock, ipcMain, sent,
    call: (channel, ...args) => handlers[channel](event, ...args),
    send: (channel, ...args) => events[channel](event, ...args),
    wait: (ms) => { time += ms; },
    actions: () => log.recent().map((e) => e.action).reverse(),
    newStore: () => createClinicalStore({ dir, now: () => time }),
  };
}

test('a locked app hands out no note, and unlocks with the passcode only', async (t) => {
  const c = setup(t);
  c.ipcMain.handle('get-meeting', async () => ({ success: true, meeting: 'secret' }));
  c.ipcMain.handle('something-new', async () => ({ success: true }));
  c.ipcMain.handle('update-meeting', async () => ({ success: true, updatedData: 'secret' }));
  c.ipcMain.handle('append-system-audio-chunk', async () => ({ success: true }));
  assert.equal((await c.call('clinical-set-passcode', '', 'short')).success, false);
  assert.equal((await c.call('clinical-set-passcode', '', 'correct horse')).success, true);
  await c.call('clinical-lock');

  assert.equal((await c.call('get-meeting', NOTE)).error_code, 'locked');
  assert.equal((await c.call('something-new')).error_code, 'locked', 'a channel nobody listed is refused');
  assert.equal((await c.call('clinical-set-passcode', '', 'other passcode')).error_code, 'locked');
  assert.equal((await c.call('append-system-audio-chunk')).success, true, 'a running recording still saves');
  const saved = await c.call('update-meeting', NOTE, {});
  assert.equal(saved.success, true, 'an edit typed just before the lock still saves');
  assert.equal(saved.updatedData, undefined);
  assert.equal((await c.call('clinical-unlock', 'wrong')).success, false);
  assert.equal((await c.call('clinical-unlock', undefined)).success, false);
  assert.equal(c.lock.isLocked(), true);
  assert.equal((await c.call('clinical-unlock', 'correct horse')).locked, false);
  assert.equal((await c.call('get-meeting', NOTE)).meeting, 'secret');
  assert.deepEqual(c.actions(), ['passcode-set', 'locked', 'changed', 'unlock-failed', 'unlock-failed', 'unlocked', 'opened']);
});

test('a note that was being read when the app locked is held back', async (t) => {
  const c = setup(t);
  await c.call('clinical-set-passcode', '', 'correct horse');
  c.ipcMain.handle('get-meeting', async () => { c.lock.lock(); return { success: true, meeting: 'secret' }; });
  assert.equal((await c.call('get-meeting', NOTE)).error_code, 'locked');
});

test('questions about notes are refused while locked; the quit dialog falls back to the native one', async (t) => {
  const c = setup(t);
  const ran = [];
  for (const channel of ['chat-global-stream', 'quit-dialog-shown', 'system-audio-recording-state']) {
    c.ipcMain.on(channel, () => ran.push(channel));
  }
  await c.call('clinical-set-passcode', '', 'correct horse');
  c.lock.lock();
  c.send('chat-global-stream', 'q1', 'who?');
  c.send('quit-dialog-shown', { id: 1 });
  c.send('system-audio-recording-state', true);
  assert.deepEqual(ran, ['system-audio-recording-state']);
  assert.equal(c.sent.length, 1);
  assert.equal(c.sent[0][1].queryId, 'q1');
});

test('starts locked, locks when idle, and never without a passcode', async (t) => {
  const c = setup(t);
  c.lock.tick(99999);
  assert.equal(c.lock.isLocked(), false);
  await c.call('clinical-set-passcode', '', 'correct horse');
  await c.call('clinical-set-idle-minutes', 2);
  c.lock.tick(119);
  assert.equal(c.lock.isLocked(), false);
  c.lock.tick(120);
  assert.equal(c.lock.isLocked(), true);
  assert.equal(createLock({ store: c.newStore, accessLog: () => c.log }).isLocked(), true);
});

test('repeated wrong passcodes wait longer, also after a restart, and the right one then works', async (t) => {
  const c = setup(t);
  await c.store.setPasscode('correct horse');
  for (let i = 0; i < 5; i += 1) await c.store.checkPasscode('wrong');
  const again = c.newStore();
  assert.deepEqual(await again.checkPasscode('correct horse'), { ok: false, waitMs: 30_000 });
  c.wait(30_001);
  assert.equal((await again.checkPasscode('correct horse')).ok, true);
  assert.equal(again.get().failures, 0);
});

test('Touch ID unlocks only when it succeeds', async (t) => {
  let ok = false;
  const c = setup(t, { touchId: { available: () => true, prompt: async () => { if (!ok) throw new Error('cancelled'); } } });
  await c.call('clinical-set-passcode', '', 'correct horse');
  c.lock.lock();
  assert.equal((await c.call('clinical-unlock-touch-id')).success, false);
  assert.equal(c.lock.isLocked(), true);
  ok = true;
  assert.equal((await c.call('clinical-unlock-touch-id')).locked, false);
});

test('outside services stay off until the agreement is confirmed', async (t) => {
  const c = setup(t);
  for (const channel of ['set-ai-provider', 'actions-approve']) c.ipcMain.handle(channel, async () => ({ success: true }));
  assert.equal((await c.call('set-ai-provider', 'cloud')).error_code, 'outside_services_off');
  assert.equal((await c.call('set-ai-provider', 'local')).success, true);
  assert.equal((await c.call('actions-approve', NOTE)).error_code, 'outside_services_off');
  await c.call('clinical-set-outside-services', true);
  assert.equal((await c.call('set-ai-provider', 'cloud')).success, true);

  const declined = setup(t, { confirm: false });
  assert.equal((await declined.call('clinical-set-outside-services', true)).outsideServices, false);
});

test('a damaged settings file means the safe answers', (t) => {
  const c = setup(t);
  fs.writeFileSync(path.join(c.dir, 'clinical.json'), '{"outsideServices":"true","requireDiskEncryption":0');
  const s = c.newStore().get();
  assert.equal(s.outsideServices, false);
  assert.equal(s.requireDiskEncryption, true);
});

test('the access record names no patient, skips refetches and failures, and stops an opening it cannot record', async (t) => {
  const c = setup(t);
  for (const channel of ['get-meeting', 'update-meeting', 'export-note-pdf']) c.ipcMain.handle(channel, async () => ({ success: true }));
  c.ipcMain.handle('delete-meeting', async () => ({ success: false }));
  await c.call('get-meeting', NOTE);
  await c.call('get-meeting', NOTE);
  await c.call('update-meeting', NOTE, {});
  await c.call('get-meeting', '/data/output/Other_summary.md');
  await c.call('export-note-pdf', 'Jane Doe.pdf', '<p>', NOTE);
  c.ipcMain.handle('export-meeting-package', async () => ({ success: true, cancelled: true }));
  await c.call('export-meeting-package', NOTE);
  await c.call('delete-meeting', { session_info: { summary_file: NOTE } });
  c.wait(5 * 60_000);
  await c.call('get-meeting', NOTE);
  const { entries } = await c.call('clinical-get-access-log', [NOTE]);
  assert.deepEqual(entries.map((e) => [e.action, e.file]), [['opened', NOTE], ['exported', NOTE], ['opened', null], ['changed', NOTE], ['opened', NOTE]]);
  assert.doesNotMatch(fs.readFileSync(path.join(c.dir, 'access-log', '2026-12.jsonl'), 'utf8'), /Jane|Doe/);

  fs.rmSync(path.join(c.dir, 'access-log'), { recursive: true });
  fs.writeFileSync(path.join(c.dir, 'access-log'), 'in the way');
  c.wait(5 * 60_000);
  await assert.rejects(c.call('get-meeting', NOTE), /could not be written/);
});

test('every channel in the policy exists', () => {
  const bridge = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
  const known = new Set([...bridge.matchAll(/\b(?:invoke|send)\(\s*'([^']+)'/g)].map((m) => m[1]));
  const named = [...WHILE_LOCKED, ...SAVES_WHILE_LOCKED, ...RETURNS_NOTES, ...EVENTS_REFUSED_WHILE_LOCKED, ...Object.keys(OUTSIDE), ...Object.keys(RECORDED)];
  assert.deepEqual(named.filter((c) => !known.has(c)), []);
});

test('disk encryption: only a clear yes counts', async () => {
  const check = (platform, folder, output) => diskEncryption(folder, {
    platform, run: async (cmd) => (typeof output === 'string' ? output : output[path.basename(cmd)] ?? ''),
  });
  assert.equal(await check('darwin', '/Users/a', 'FileVault is On.\n'), 'on');
  assert.equal(await check('darwin', '/Users/a', 'FileVault is On.\nEncryption in progress: Percent completed = 12'), 'off');
  assert.equal(await check('darwin', '/Users/a', 'FileVault is Off.\n'), 'off');
  assert.equal(await check('darwin', '/Users/a', ''), 'unknown');
  assert.equal(await check('darwin', '/Volumes/USB/notes', '   FileVault:                 No\n'), 'off');
  assert.equal(await check('win32', 'C:\\Users\\a', '1\r\n'), 'on');
  assert.equal(await check('win32', 'C:\\Users\\a', '2\r\n'), 'off');
  assert.equal(await check('win32', '\\\\server\\share', '1'), 'unknown');
  assert.equal(await check('linux', '/home/a', { findmnt: '/dev/mapper/root\n', lsblk: 'lvm\ncrypt\npart\ndisk\n' }), 'on');
  assert.equal(await check('linux', '/home/a', { findmnt: '/dev/sda2\n', lsblk: 'part\ndisk\n' }), 'off');
  assert.equal(await check('linux', '/home/a', { findmnt: 'overlay\n' }), 'unknown');
});

test('cloud drives are recognised by their folder', () => {
  for (const p of ['/Users/a/Library/Mobile Documents/x', '/Users/a/Library/CloudStorage/Box-Box/x', '/Users/a/Dropbox', 'C:\\Users\\a\\OneDrive - Clinic\\n']) assert.equal(isCloudFolder(p), true, p);
  for (const p of ['/Users/a/Library/Application Support/sevawell', 'C:\\Users\\a\\Boxes', '/home/a/notes']) assert.equal(isCloudFolder(p), false, p);
});

test('backend jobs run local-only, without a cloud key, while outside services are off', async (t) => {
  t.after(() => setBackendEnvOverride(() => null));
  setBackendEnvOverride(() => LOCAL_ONLY_ENV);
  const child = spawn(process.execPath, ['-e', 'console.log(JSON.stringify([process.env.STENOAI_LOCAL_ONLY, process.env.OLLAMA_NO_CLOUD, process.env.STENOAI_CLOUD_API_KEY]))'], { env: { STENOAI_CLOUD_API_KEY: 'k' } });
  let out = '';
  for await (const chunk of child.stdout) out += chunk;
  assert.deepEqual(JSON.parse(out), ['1', '1', null]);
});
