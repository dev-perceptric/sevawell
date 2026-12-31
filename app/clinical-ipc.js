'use strict';

/**
 * Patient-privacy guard: every request from the window passes through here.
 *
 *   guardIpc()             wraps ipcMain.handle/on before any handler registers:
 *                          refuses while locked, refuses outside services
 *                          without an agreement, and writes the access record.
 *   registerClinicalIpc()  the settings, lock and record handlers.
 *
 * The channel lists are the policy. While locked only the listed channels
 * answer, so a new handler is refused until someone adds it on purpose.
 */

const { IDLE_CHOICES } = require('./clinical-store');

const LOCKED_ERROR = 'Sevawell is locked. Unlock it to continue.';
const OUTSIDE_ERROR = 'Outside services are off. You can turn them on in Settings, Security, once your clinic has a signed agreement with the provider.';

// What still runs while locked: unlocking, a recording already under way (it
// must reach the disk), and window housekeeping. None of these return a note.
const WHILE_LOCKED = new Set([
  'clinical-get-status', 'clinical-unlock', 'clinical-unlock-touch-id', 'clinical-lock',
  'open-system-audio-file', 'append-system-audio-chunk', 'close-system-audio-file',
  'claim-system-audio-capture', 'process-system-audio-recording', 'process-recording',
  'pause-recording-ui', 'resume-recording-ui', 'stop-recording-ui', 'enable-loopback-audio',
  'disable-loopback-audio', 'start-linux-loopback', 'stop-linux-loopback', 'live-transcribe-stop',
  'save-meeting-notes', 'get-queue-status', 'get-call-microphone', 'get-microphone',
  'get-system-audio', 'get-system-audio-support', 'get-silence-auto-stop', 'get-notifications',
  'get-transcription-engine', 'get-auto-summarize', 'get-app-version', 'get-privacy-notice-seen',
  'check-microphone-permission', 'set-title-bar-theme',
  // Native notices about that recording; main leaves the note's title out while locked.
  'show-microphone-changed-notification', 'show-system-audio-mic-only-notification',
  'show-system-audio-only-notification', 'show-silence-auto-stop-notification',
  'show-note-ready-notification', 'show-transcript-ready-notification', 'close-notification-window',
]);

// Answers that hold notes. One that arrives after the lock is held back.
const RETURNS_NOTES = new Set(['get-meeting', 'list-meetings', 'load-chat-sessions', 'query-transcript', 'org-get-meeting', 'org-list-meetings']);

// Edits typed just before the lock still reach the disk. They answer with how
// the save went, and with nothing the page did not send itself.
const SAVES_WHILE_LOCKED = new Set(['update-meeting', 'update-report', 'save-chat-sessions']);
const saveOutcome = ({ success, error, error_code, edited_fields, content } = {}) => ({ success, error, error_code, edited_fields, content });

// Fire-and-forget channels are capture and window plumbing, except these. The
// quit dialog is drawn under the lock screen; without its "shown" answer the
// main process falls back to the system's own dialog.
const EVENTS_REFUSED_WHILE_LOCKED = new Set([
  'query-transcript-stream', 'chat-context-stream', 'chat-global-stream', 'org-chat-stream', 'quit-dialog-shown',
]);

const always = () => true;
// Channels that would hand session content to another company or app.
const OUTSIDE = {
  'set-ai-provider': (provider) => provider !== 'local',
  'set-transcription-engine': (engine) => engine === 'openai-asr',
  'set-obsidian-sync': (enabled) => enabled !== false,
  'org-ai-chat': always,
  'org-chat-stream': always,
  'org-create-meeting': always,
  'org-share-meeting': always,
  'org-set-auto-backup': (enabled) => enabled !== false,
  'actions-set-enabled': (_id, enabled) => enabled !== false,
  'actions-authorize': always,
  'actions-connect-connector': always,
  'actions-add-custom': always,
  'actions-add-local': always,
  'actions-approve': always,
  'actions-propose-share': always,
  'chat-action-approve': always,
};

// Channel -> what the access record says. `file` picks the note's path (or its
// stem) from the arguments; `result` picks it from the answer. Actions sent to
// connected apps are recorded where they run (main.js, onActionRun), because
// some run without a request from the window.
const first = (file) => file;
const stem = (params) => params?.meetingStem;
const RECORDED = {
  'get-meeting': { action: 'opened', file: first },
  'org-get-meeting': { action: 'opened-shared' },
  'query-transcript': { action: 'asked-ai', file: first },
  'query-transcript-stream': { action: 'asked-ai', file: (_id, file) => file },
  'chat-context-stream': { action: 'asked-ai', file: (_id, request) => request?.file },
  'chat-global-stream': { action: 'asked-ai' },
  'update-meeting': { action: 'changed', file: first },
  'regen-meeting-title': { action: 'changed', file: first },
  'confirm-speaker': { action: 'changed', file: stem },
  'mark-speaker-cluster': { action: 'changed', file: stem },
  'get-speaker-sample-audio': { action: 'played', file: first },
  'update-report': { action: 'changed', file: first },
  'delete-report': { action: 'changed', file: first },
  'reprocess-meeting': { action: 'changed', file: first },
  'generate-report-meeting': { action: 'changed', file: first },
  'delete-meeting': { action: 'deleted', file: (m) => m?.session_info?.summary_file },
  'undo-delete-meeting': { action: 'restored', result: (r) => r?.meeting?.session_info?.summary_file },
  'import-meeting-package': { action: 'imported', result: (r) => r?.summaryFile },
  'export-transcript': { action: 'exported', file: (_name, _content, file) => file },
  'export-note-pdf': { action: 'exported', file: (_name, _html, file) => file },
  'export-meeting-package': { action: 'exported', file: first },
  'share-note-file': { action: 'shared', file: (_kind, _name, _payload, _anchor, _text, file) => file },
  'org-share-meeting': { action: 'shared', file: (p) => p?.summaryFile },
  'org-create-meeting': { action: 'shared' },
  'org-try-auto-backup': { action: 'shared', file: (p) => p?.summaryFile, when: (r) => r?.attempted === true },
  'org-unshare-by-summary': { action: 'unshared', file: first },
  'org-delete-meeting': { action: 'unshared' },
};

function guardIpc({ ipcMain, isLocked, outsideAllowed, accessLog, log = () => {} }) {
  const record = (channel, args, result) => {
    const rule = RECORDED[channel];
    if (!rule || (rule.when && !rule.when(result))) return;
    const file = rule.result ? rule.result(result) : rule.file?.(...args);
    try {
      accessLog().append(rule.action, { file: typeof file === 'string' ? file : null });
    } catch (e) {
      log(`[access-log] could not be written: ${e.code || e.message}`);
      throw new Error('The access record could not be written, so this was stopped. Check that the disk has free space.', { cause: e });
    }
  };
  const outsideRefused = (channel, args) => Boolean(OUTSIDE[channel]?.(...args)) && !outsideAllowed();

  const handle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = (channel, fn) => handle(channel, async (event, ...args) => {
    if (isLocked() && !WHILE_LOCKED.has(channel) && !SAVES_WHILE_LOCKED.has(channel)) {
      return { success: false, error: LOCKED_ERROR, error_code: 'locked' };
    }
    if (outsideRefused(channel, args)) return { success: false, error: OUTSIDE_ERROR, error_code: 'outside_services_off' };
    // Opening is recorded first, so a note is never shown without a line for it.
    if (channel === 'get-meeting') record(channel, args);
    const result = await fn(event, ...args);
    // Locked while the answer was on its way: it stays here.
    if (isLocked() && RETURNS_NOTES.has(channel)) return { success: false, error: LOCKED_ERROR, error_code: 'locked' };
    if (channel !== 'get-meeting' && result?.success !== false && !result?.cancelled) {
      // The change is made by now; failing it would misreport what happened.
      try { record(channel, args, result); } catch (_) { /* logged above */ }
    }
    if (isLocked() && SAVES_WHILE_LOCKED.has(channel)) return saveOutcome(result);
    return result;
  });

  const on = ipcMain.on.bind(ipcMain);
  ipcMain.on = (channel, fn) => on(channel, (event, ...args) => {
    const locked = isLocked() && EVENTS_REFUSED_WHILE_LOCKED.has(channel);
    if (locked || outsideRefused(channel, args)) {
      if (channel !== 'quit-dialog-shown' && !event.sender.isDestroyed()) {
        event.sender.send('query-done', { queryId: args[0], success: false, error: locked ? LOCKED_ERROR : OUTSIDE_ERROR });
      }
      return undefined;
    }
    try { record(channel, args); } catch (e) {
      event.sender.send('query-done', { queryId: args[0], success: false, error: e.message });
      return undefined;
    }
    return fn(event, ...args);
  });
}

/** The lock itself: state in memory, passcode in the store. Starts locked when one is set. */
function createLock({ store, accessLog, onChange = () => {} }) {
  // Read on first use: the data folder is not known yet while main.js loads.
  let locked = null;
  const isLocked = () => (locked ??= Boolean(store().get().lock));
  const change = (next, action) => {
    if (isLocked() === next) return;
    locked = next;
    try { accessLog().append(action); } catch (_) { /* a full disk must not keep the app open or shut */ }
    onChange(locked);
  };
  return {
    isLocked,
    lock() { if (store().get().lock) change(true, 'locked'); },
    release: () => change(false, 'unlocked'),
    /** Called on a timer with the seconds since the last key or mouse input. */
    tick(idleSeconds) { if (idleSeconds >= store().get().idleMinutes * 60) this.lock(); },
  };
}

function registerClinicalIpc({
  ipcMain, store, lock, accessLog, storageSafety, touchId = null, confirmOutsideServices, relaxed = false,
}) {
  const safely = (fn) => async (_event, ...args) => {
    try {
      return { success: true, ...(await fn(...args)) };
    } catch (e) {
      return { success: false, error: e.message };
    }
  };
  const refuse = ({ waitMs }) => {
    throw new Error(waitMs
      ? `Too many tries. Please wait ${waitMs < 60_000 ? `${Math.ceil(waitMs / 1000)} seconds` : `${Math.ceil(waitMs / 60_000)} minutes`}.`
      : 'That passcode doesn’t match. Please try again.');
  };
  const verify = async (passcode) => {
    const result = await store().checkPasscode(passcode);
    if (!result.ok) {
      try { accessLog().append('unlock-failed'); } catch (_) { /* the refusal matters more */ }
      refuse(result);
    }
  };
  const status = () => {
    const s = store().get();
    return {
      locked: lock.isLocked(),
      hasPasscode: Boolean(s.lock),
      suggestPasscode: !s.lock && !relaxed,
      touchId: Boolean(s.lock && touchId?.available()),
      idleMinutes: s.idleMinutes,
      idleChoices: IDLE_CHOICES,
      outsideServices: s.outsideServices,
      requireDiskEncryption: s.requireDiskEncryption,
    };
  };

  ipcMain.handle('clinical-get-status', safely(async () => status()));
  ipcMain.handle('clinical-get-storage-safety', safely(async () => storageSafety()));
  ipcMain.handle('clinical-lock', safely(async () => { lock.lock(); return status(); }));
  ipcMain.handle('clinical-unlock', safely(async (passcode) => {
    await verify(passcode);
    lock.release();
    return status();
  }));
  ipcMain.handle('clinical-unlock-touch-id', safely(async () => {
    if (!store().get().lock || !touchId?.available()) throw new Error('Touch ID is not available.');
    try { await touchId.prompt(); } catch (_) { throw new Error('Touch ID didn’t work. You can use your passcode.'); }
    store().clearFailures();
    lock.release();
    return status();
  }));
  ipcMain.handle('clinical-set-passcode', safely(async (current, next) => {
    await verify(current);
    await store().setPasscode(next);
    accessLog().append('passcode-set');
    return status();
  }));
  ipcMain.handle('clinical-remove-passcode', safely(async (current) => {
    await verify(current);
    store().clearPasscode();
    accessLog().append('passcode-removed');
    return status();
  }));
  ipcMain.handle('clinical-set-idle-minutes', safely(async (minutes) => {
    if (!IDLE_CHOICES.includes(minutes)) throw new Error('Choose one of the listed times.');
    store().save({ idleMinutes: minutes });
    return status();
  }));
  ipcMain.handle('clinical-set-outside-services', safely(async (allowed) => {
    // A native dialog, which a compromised page can neither draw nor click.
    if (allowed === true && !(await confirmOutsideServices())) return status();
    accessLog().append(allowed === true ? 'outside-services-on' : 'outside-services-off');
    store().logKey(); // the notes server for AI apps records its reads with it
    store().save({ outsideServices: allowed === true });
    return status();
  }));
  ipcMain.handle('clinical-set-require-disk-encryption', safely(async (required) => {
    accessLog().append(required === false ? 'disk-check-off' : 'disk-check-on');
    store().save({ requireDiskEncryption: required !== false });
    return status();
  }));
  ipcMain.handle('clinical-get-access-log', safely(async (summaryFiles) => {
    const files = new Map((Array.isArray(summaryFiles) ? summaryFiles : []).map((f) => [accessLog().noteId(f), f]));
    return { entries: accessLog().recent(100).map((e) => ({ ...e, file: files.get(e.note) ?? null })) };
  }));
}

module.exports = { guardIpc, createLock, registerClinicalIpc, WHILE_LOCKED, SAVES_WHILE_LOCKED, RETURNS_NOTES, EVENTS_REFUSED_WHILE_LOCKED, OUTSIDE, RECORDED, OUTSIDE_ERROR };
