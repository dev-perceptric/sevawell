/**
 * Stands in for Electron's main process for somebody who is signed in. The interface is the desktop
 * app's own. Recording happens in this page; writing and saving happen on our server.
 */
import { broadcast, ipcMain, webUtils } from 'electron';
import { install } from '../../e2e-mock-ipc.js';
import { withAddedNotes } from '../../note-sections.js';
import { updateReportInSidecar } from '../../report-body.js';
import { notify } from '../notice.js';
import { download, printNote } from '../print.js';
import { actAs, get, job, send, whenSignedOut } from './api.js';
import { calendar as makeCalendar } from './calendar.js';
import { documents as makeDocuments, settleFiles } from './documents.js';
import { formats as makeFormats } from './formats.js';
import { fromFile, toFile } from './notefile.js';
import { records } from './records.js';
import { safe } from './safe.js';
import { nameSpeakers, speakersIn } from './speakers.js';
import { fileOf, idOf, material, visits as makeVisits, words } from './visits.js';

const UNDO = 8000;
const IDLE = 30 * 60 * 1000;
const EDITABLE = ['summary', 'participants', 'key_points', 'action_items', 'discussion_areas'];

/** Asks for files. Resolves with none when the person changes their mind. */
function choose(accept, multiple = false) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
    input.onchange = () => resolve([...input.files]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

export function openAccount(me) {
  actAs(me.user.id);
  const notes = records('note');
  const docs = records('doc');
  const formats = makeFormats(docs);
  const copies = safe(me.user.id, async () => (await get('/api/recording-key')).key);
  const visits = makeVisits({ notes, formats, broadcast, notify, can: () => me, copies });
  const calendar = makeCalendar({ broadcast, notify });
  const files = makeDocuments(docs);
  let callNext = false; // the next recording is of a video call
  const leaving = new Map(); // id → a deleted note that can still come back
  const chats = new Set(); // chats this window has seen, so one that is missing was deleted here
  const asking = new Map(); // a question's id → how to stop it

  // The desktop app's own test answers fill in for what a page does not have, such as a tray icon.
  const handle = ipcMain.handle;
  const on = ipcMain.on;
  install({ ipcMain });
  const ours = (channels) => {
    for (const [channel, fn] of Object.entries(channels)) {
      handle(channel, async (_event, ...args) => {
        try {
          return { success: true, ...(await fn(...args)) };
        } catch (error) {
          return { success: false, error: visits.failure(error), ...(error.cancelled && { cancelled: true }), ...(error.code && { error_code: error.code }) };
        }
      });
    }
  };

  // Notes

  const byDate = (a, b) => Date.parse(b.session_info.processed_at) - Date.parse(a.session_info.processed_at);
  const listed = async (full) => {
    const all = (await notes.list(full)).filter((n) => n.session_info?.summary_file && !leaving.has(idOf(n.session_info.summary_file)));
    return (await Promise.all(all.map(visits.honest))).sort(byDate);
  };
  const oneOrMore = async (files) => (await Promise.all(files.map((file) => notes.read(idOf(file))))).filter(Boolean);

  async function commit(id, options) {
    const held = leaving.get(id);
    if (!held) return;
    clearTimeout(held.timer);
    try {
      await notes.remove(id, options);
      visits.forget(id);
    } finally {
      leaving.delete(id);
    }
  }

  ours({
    'list-meetings': async () => ({ meetings: await listed() }),
    'get-meeting': async (file) => {
      const note = await notes.read(idOf(file));
      if (!note) throw new Error('This note isn’t here any more.');
      return { meeting: await visits.honest(note) };
    },
    'update-meeting': async (file, patch) => {
      const changed = EDITABLE.filter((key) => patch?.[key] !== undefined && key !== 'participants');
      const body = await notes.change(idOf(file), (note) => {
        for (const key of EDITABLE) if (patch[key] !== undefined) note[key] = patch[key];
        if (typeof patch.name === 'string' && patch.name.trim()) note.session_info.name = patch.name.trim();
        if (typeof patch.user_notes === 'string') {
          const base = patch.base_user_notes;
          note.user_notes = typeof base === 'string' ? withAddedNotes(patch.user_notes, base, note.user_notes ?? '') : patch.user_notes;
        }
        if (changed.length) note.edited_fields = [...new Set([...(note.edited_fields ?? []), ...changed])];
        note.session_info.updated_at = new Date().toISOString();
      });
      return { message: 'Saved', edited_fields: changed, user_notes: body.user_notes };
    },
    'delete-meeting': async (note) => {
      const id = idOf(note?.session_info?.summary_file);
      if ((await notes.read(id))?.reports?.some((r) => r.signed)) {
        const error = new Error('This note is signed, so it stays in your account.');
        notify(error.message);
        throw error;
      }
      const deadline = Date.now() + UNDO;
      leaving.set(id, { note, timer: setTimeout(() => commit(id).catch((error) => notify(`The note couldn’t be deleted. ${visits.failure(error)}`)), UNDO + 1000) });
      return { id, deadline };
    },
    'undo-delete-meeting': async (id) => {
      const held = leaving.get(id);
      if (!held) throw new Error('This note is already deleted.');
      clearTimeout(held.timer);
      leaving.delete(id);
      return { meeting: held.note };
    },
    'commit-delete-meeting': (id) => commit(id),
    'list-pending-deletes': async () => ({ pending: [] }),
    'save-meeting-notes': async (name, text) => visits.typed(name, text),
    'recording-available': async (file) => ({ available: visits.hasSound(idOf(file)) }),
    'reprocess-meeting': async (file, _title, name, again) => {
      const id = idOf(file);
      if (again && !visits.hasSound(id)) throw Object.assign(new Error('The recording isn’t in this window any more.'), { code: 'retranscribe_no_audio' });
      if (!again && !me.notes) {
        notify('Writing notes isn’t connected yet. Add the Anthropic key on your server to turn it on.');
        throw Object.assign(new Error('No key'), { code: 'generation_not_configured' });
      }
      try {
        await (again ? visits.again(id) : visits.rewrite(id, name));
      } catch (error) {
        if (!again) notify(visits.failure(error));
        throw error;
      }
      broadcast('summary-complete', { success: true, summaryFile: file, sessionName: name });
      broadcast('processing-complete', { success: true, summaryFile: file, sessionName: name, message: '', notesGenerated: true });
      return { message: 'Done' };
    },
    'regen-meeting-title': async (file) => {
      if (!me.notes) throw new Error('Writing titles isn’t connected yet. Add the Anthropic key on your server to turn it on.');
      await visits.retitle(idOf(file));
    },
    'generate-report-meeting': async (file, templateId) => {
      const sessionName = (await notes.read(idOf(file)))?.session_info.name;
      try {
        if (!me.notes) throw new Error('Writing notes isn’t connected yet. Add the Anthropic key on your server to turn it on.');
        const report = await visits.report(idOf(file), templateId, (chunk) => broadcast('summary-chunk', { chunk, sessionName, summaryFile: file }));
        broadcast('summary-complete', { success: true, sessionName, summaryFile: file, report: true });
        return { report };
      } catch (error) {
        broadcast('summary-complete', { success: false, sessionName, summaryFile: file, report: true });
        notify(visits.failure(error));
        throw error;
      }
    },
    'set-active-report': async (file, id) => {
      await notes.change(idOf(file), (note) => {
        if (id && id !== 'standard') note.active_report = id;
        else delete note.active_report;
      });
    },
    'delete-report': async (file, id) => {
      await notes.change(idOf(file), (note) => {
        note.reports = (note.reports ?? []).filter((r) => r.id !== id);
        if (note.active_report === id) delete note.active_report;
      });
    },
    'update-report': async (file, id, frontmatter, body) => {
      let content = '';
      await notes.change(idOf(file), (note) => {
        const result = updateReportInSidecar({ reports: note.reports ?? [] }, id, frontmatter, body);
        if (!result.ok) throw new Error(result.error);
        note.reports = result.sidecar.reports;
        content = result.content;
      });
      return { content };
    },
    'export-note-pdf': async (filename, html) => { await printNote(html, filename); },
    'export-transcript': async (filename, text) => { download(filename, text); },
    'export-meeting-package': async (file) => {
      const note = await notes.read(idOf(file));
      if (!note) throw new Error('This note isn’t here any more.');
      const saved = toFile(note);
      download(saved.filename, saved.text, 'application/json');
    },
    'import-meeting-package': async (path) => {
      const file = path ? visits.take(path) : (await choose('.sevawell'))[0];
      if (!file) return { cancelled: true };
      const id = visits.newId();
      const note = await fromFile(file, { id, summaryFile: fileOf(id) });
      await notes.change(id, (body) => { Object.assign(body, note); }, {});
      broadcast('meeting-transfer-imported', { summaryFile: fileOf(id) });
      return {};
    },
  });

  // Recording

  ours({
    // Nothing is waited for before visits.start: a browser only shares a tab straight after a click.
    'start-recording-ui': (name, _trigger, appendTo) => {
      const call = callNext;
      callNext = false;
      return visits.start(String(name ?? '').trim() || 'Note', appendTo, call);
    },
    'stop-recording-ui': () => visits.stop(),
    'pause-recording-ui': async () => visits.pause(),
    'resume-recording-ui': async () => visits.resume(),
    'get-queue-status': async () => visits.queue(),
    'get-live-transcript-state': async () => visits.preview(),
    // A page can't listen for keys while another window is in front.
    'get-record-hotkey': async () => ({ enabled: false, registered: false, accelerator: '' }),
    'select-audio-file': async () => {
      const [file] = await choose('audio/*,video/mp4,video/quicktime,.m4a,.caf,.aiff,.flac');
      if (!file) throw new Error('Nothing chosen');
      return { filePath: visits.hold(file) };
    },
    'process-recording': async (path, name) => {
      try {
        await visits.bring(path, name);
      } catch (error) {
        notify(visits.failure(error));
        throw error;
      }
    },
  });
  webUtils.getPathForFile = (file) => visits.hold(file);

  // Folders, templates and settings

  const inFolders = async (edit) => (await docs.change('folders', (body) => { body.folders ??= []; edit(body); }, {})).folders;
  const oneFolder = (id, edit) => inFolders((body) => { const folder = body.folders.find((f) => f.id === id); if (folder) edit(folder); });
  const noteFolders = (file, edit) => notes.change(idOf(file), (note) => {
    note.folders = [...new Set(edit(note.folders ?? []))];
    note.session_info.folders = note.folders;
  });
  ours({
    'list-folders': async () => ({ folders: ((await docs.read('folders'))?.folders ?? []).sort((a, b) => a.order - b.order) }),
    'create-folder': async (name, color) => {
      const folder = { id: `f-${crypto.randomUUID()}`, name: String(name).trim(), color: color || '#1f7a68', icon: 'folder', order: 0 };
      await inFolders((body) => { body.folders = [...body.folders.filter((f) => f.id !== folder.id), { ...folder, order: body.folders.length }]; });
      return { folder };
    },
    'rename-folder': async (id, name) => { await oneFolder(id, (f) => { f.name = String(name).trim() || f.name; }); },
    'update-folder-icon': async (id, icon) => { await oneFolder(id, (f) => { f.icon = icon; }); },
    'reorder-folders': async (ids) => { await inFolders((body) => { for (const f of body.folders) f.order = ids.includes(f.id) ? ids.indexOf(f.id) : ids.length; }); },
    'delete-folder': async (id) => {
      const inside = (await listed()).filter((n) => n.folders?.includes(id));
      await Promise.all(inside.map((n) => noteFolders(n.session_info.summary_file, (f) => f.filter((x) => x !== id))));
      await inFolders((body) => { body.folders = body.folders.filter((f) => f.id !== id); });
    },
    'add-meeting-to-folder': async (file, id) => { await noteFolders(file, (f) => [...f, id]); },
    'remove-meeting-from-folder': async (file, id) => { await noteFolders(file, (f) => f.filter((x) => x !== id)); },
    'list-templates': async () => ({ templates: await formats.all(), default_template_id: await formats.usual() }),
    'save-template': async (template) => ({ template: await formats.save(template) }),
    'delete-template': async (id) => { await formats.remove(id); },
    'reset-template': async (id) => { await formats.reset(id); },
    'set-default-template': async (id) => { await formats.setUsual(id); },
    'recipes-list': async () => ({ recipes: (await docs.read('recipes'))?.recipes ?? [] }),
    'recipes-save': async (input) => {
      const recipe = { description: '', ...input, id: input.id || `r_${crypto.randomUUID()}`, updatedAt: Date.now() };
      await docs.change('recipes', (body) => { body.recipes = [...(body.recipes ?? []).filter((r) => r.id !== recipe.id), recipe]; }, {});
      return { recipe };
    },
    'recipes-delete': async (id) => {
      await docs.change('recipes', (body) => { body.recipes = (body.recipes ?? []).filter((r) => r.id !== id); }, {});
      return { deleted: true };
    },
    'load-chat-sessions': async () => {
      const data = (await docs.read('chats')) ?? { sessions: [] };
      for (const chat of data.sessions) chats.add(chat.id);
      return { data };
    },
    // The interface sends every chat it knows. Another window may have added some, or gone on with one.
    'save-chat-sessions': async (data) => {
      const here = new Set(data.sessions.map((chat) => chat.id));
      let gone = [];
      await files.keep(data.sessions);
      await docs.change('chats', (body) => {
        const saved = new Map((body.sessions ?? []).map((chat) => [chat.id, chat]));
        body.sessions = [
          ...data.sessions.map((chat) => (saved.get(chat.id)?.updatedAt > chat.updatedAt ? saved.get(chat.id) : chat)),
          ...[...saved.values()].filter((chat) => !here.has(chat.id) && !chats.has(chat.id)),
        ];
        gone = settleFiles(body);
      }, {});
      for (const id of here) chats.add(id);
      await files.drop(gone);
    },
    // So the interface says that text goes to a cloud service, which is true here.
    'get-ai-provider': async () => ({ ai_provider: 'cloud', cloud_provider: 'anthropic', cloud_api_key_set: true, cloud_api_url: '', cloud_model: '', model: '', remote_ollama_url: '' }),
    'get-user-name': async () => ({ user_name: me.user.name }),
    'show-note-ready-notification': async ({ title, summaryFile, failed, hardFailure }) => {
      if (hardFailure) notify(`${title} couldn’t be finished. Please try again.`);
      else notify(failed ? `${title} needs your attention.` : `${title} is ready. Open it.`, () => broadcast('navigate-to-meeting', { summaryFile }));
    },
    'show-transcript-ready-notification': async ({ title, summaryFile }) => notify(`The transcript of ${title} is ready. Open it.`, () => broadcast('navigate-to-meeting', { summaryFile })),
  });
  ours({
    'chat-attachment-pick': async (room) => {
      const chosen = await choose('.pdf,.docx,.txt,.md,.csv', true);
      const most = Math.min(Number.isInteger(room) && room > 0 ? room : 5, 5);
      const result = await files.addAll(chosen.slice(0, most));
      if (chosen.length > most) result.errors.push({ name: '', code: 'too-many', error: '' });
      return { cancelled: !chosen.length, ...result };
    },
    'chat-attachment-add': async (paths) => files.addAll(paths.map((path) => visits.take(path)).filter(Boolean).slice(0, 5)),
    'chat-attachment-remove': async (id) => ({ removed: files.forget(id) }),
    'chat-attachment-read': async (id) => {
      const text = await files.text(id);
      if (text === null) throw new Error('This document isn’t here any more.');
      return { text };
    },
  });

  // Calendar. Without a key on the server there is nothing to connect, so the home page doesn't offer it.

  ours({
    'get-calendar-events': async () => {
      // An empty list would tell people that their day is clear.
      if (!me.calendar.on) throw new Error('Calendars aren’t connected on this server yet.');
      return calendar.events();
    },
  });
  for (const provider of ['google', 'outlook']) {
    ours({
      [`${provider}-auth-start`]: () => calendar.connect(provider),
      [`${provider}-auth-cancel`]: () => calendar.cancel(provider),
      [`${provider}-auth-status`]: async () => (me.calendar.on ? calendar.status(provider) : { connected: false }),
      [`${provider}-auth-disconnect`]: () => calendar.disconnect(provider),
    });
  }

  // Questions

  const dayOf = (note) => {
    const d = new Date(note.session_info.processed_at);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };
  function asText(note, whole) {
    const report = note.reports?.find((r) => r.id === note.active_report) ?? note.reports?.at(-1);
    const list = (title, items) => (items?.length ? `${title}:\n${items.map((x) => `- ${x}`).join('\n')}` : '');
    return [
      note.summary, list('Key points', note.key_points), list('Next steps', note.action_items),
      note.user_notes && `The clinician’s own notes:\n${note.user_notes}`, report && `${report.template_name}:\n${report.content}`,
      (whole || (!note.summary && !report)) && words(note) && `Transcript:\n${words(note)}`,
    ].filter(Boolean).join('\n\n').slice(0, whole ? 400_000 : 28_000);
  }
  /** The server takes 20 visits. With more, the ones that share words with the question go first. */
  function closest(all, question) {
    const looked = new Set(question.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
    const score = (note) => {
      const text = `${note.session_info.name} ${asText(note, false)}`.toLowerCase();
      return [...looked].filter((word) => text.includes(word)).length;
    };
    return all.map((note, i) => ({ note, i, s: score(note) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 20).map((x) => x.note);
  }
  async function chosenVisits({ scope, file, folder, question, alone }) {
    if (scope === 'live') {
      const now = visits.soFar();
      if (!now?.text) throw new Error('Nothing has been written down yet. Try again in a moment.');
      return [{ title: now.title, date: dayOf({ session_info: { processed_at: Date.now() } }), text: now.text }];
    }
    let chosen;
    if (file) chosen = await oneOrMore([file]);
    else {
      const all = await listed(true);
      chosen = closest(folder ? all.filter((n) => n.folders?.includes(folder)) : all, question);
    }
    const sessions = chosen.map((n) => ({ title: n.session_info.name.slice(0, 200) || 'Visit', date: dayOf(n), text: asText(n, chosen.length === 1) })).filter((s) => s.text.trim());
    if (!sessions.length && alone) return [];
    if (!sessions.length) throw new Error(folder ? 'There are no notes in this folder yet.' : 'There are no notes to look through yet. Record a visit first.');
    return sessions;
  }
  /** The server takes 600,000 letters. Documents get at least half, because somebody chose them. */
  function fitting(sessions) {
    let room = 300_000;
    return sessions.map((s) => {
      const text = s.text.slice(0, room);
      room -= text.length;
      return { ...s, text };
    }).filter((s) => s.text);
  }
  function written(parts, sessions, attached) {
    const sources = [...sessions.map((s) => `${s.title}, ${s.date}`), ...attached.map((d) => d.title)];
    const text = parts.map((p) => p.text).join('');
    const quotes = new Map(parts.flatMap((p) => p.quotes).map((q) => [q.text, q]));
    const shown = [...quotes.values()].slice(0, 5);
    if (!shown.length) return text;
    const from = (q) => (sources.length > 1 ? ` (${sources[q.session]})` : '');
    const title = !attached.length ? 'From your notes' : sessions.length ? 'From your notes and documents' : 'From your documents';
    return `${text}\n\n**${title}**\n\n${shown.map((q) => `> ${q.text.replace(/\s*\n+\s*/g, ' ')}${from(q)}`).join('\n\n')}`;
  }
  async function ask(queryId, request) {
    const stop = new AbortController();
    asking.set(queryId, stop);
    const question = String(request.question ?? '').slice(0, 2000);
    try {
      if (!me.notes) throw new Error('Answers aren’t connected yet. Add the Anthropic key on your server to turn them on.');
      const chosen = (request.attachments ?? []).slice(0, 5);
      const all = await chosenVisits({ ...request, question, alone: chosen.length > 0 });
      const sessions = chosen.length ? fitting(all) : all;
      const attached = await files.forQuestion(chosen, 600_000 - sessions.reduce((n, s) => n + s.text.length, 0));
      const history = (request.history ?? []).filter((m) => m.content?.trim()).slice(-20).map((m) => ({ role: m.role, content: m.content.slice(0, 20_000) }));
      const { answer } = await job('/api/ask', { json: { question, sessions, attached, history }, signal: stop.signal });
      if (stop.signal.aborted) return;
      broadcast('query-chunk', { queryId, chunk: written(answer, sessions, attached) });
      broadcast('query-done', { queryId, success: true });
    } catch (error) {
      if (!stop.signal.aborted) broadcast('query-done', { queryId, success: false, error: visits.failure(error) });
    } finally {
      asking.delete(queryId);
    }
  }
  on('query-transcript-stream', (_e, id, file, question) => void ask(id, { scope: 'meeting', file, question }));
  on('chat-global-stream', (_e, id, question, folder) => void ask(id, { scope: 'notes', question, folder }));
  on('chat-context-stream', (_e, id, request) => void ask(id, request ?? {}));
  on('query-cancel', (_e, id) => asking.get(id)?.abort());
  on('recording-capture-error', (_e, message) => notify(message));

  // Signing in again, and signing out by itself

  let waiting = null;
  const signedOut = () => {
    waiting ??= new Promise((resolve) => {
      window.addEventListener('sevawell:signed-in', () => { waiting = null; resolve(); }, { once: true });
      window.dispatchEvent(new CustomEvent('sevawell:signed-out'));
    });
    return waiting;
  };
  whenSignedOut(signedOut);
  const endSession = () => send('DELETE', '/api/session', undefined, { ask: false }).catch((error) => {
    if (error.status !== 401) throw error; // 401 means that this person is signed out already.
  });

  // All tabs share one sign-in, so they also share when it was last used.
  const USED = 'sevawell-used';
  const lastUsed = () => Number(localStorage.getItem(USED)) || 0;
  const use = () => { if (Date.now() - lastUsed() > 5000) localStorage.setItem(USED, String(Date.now())); };
  use();
  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(event, () => { if (!waiting) use(); }, { passive: true, capture: true });
  let ending = false;
  setInterval(() => {
    if (visits.busy) use();
    if (!waiting) ending = false;
    if (!waiting && Date.now() - lastUsed() > IDLE) {
      ending = true;
      void signedOut();
    }
    // Tried again until it works: without a connection, the sign-in would otherwise stay valid.
    if (ending) void endSession().then(() => { ending = false; }, () => {});
  }, 20_000);
  // The server forgets a sign-in after an hour without requests, and a recording makes none.
  setInterval(() => { if (visits.busy) void get('/api/account/access').catch(() => {}); }, 5 * 60 * 1000);

  // One tab at a time. It looks again now and then: another tab may crash later, or the server can't be reached yet.
  const recover = () => navigator.locks?.request('sevawell-recover', { ifAvailable: true }, (lock) => lock && visits.recover()).catch(() => {});
  setTimeout(recover, 1500);
  setInterval(recover, 2 * 60 * 1000);

  window.addEventListener('beforeunload', (event) => { if (visits.unsaved) event.preventDefault(); });
  window.addEventListener('pagehide', () => { for (const id of [...leaving.keys()]) void commit(id, { keepalive: true, ask: false }).catch(() => {}); });

  return {
    micLevel: visits.level,
    get busy() { return visits.unsaved; },
    async signOut() {
      try {
        await Promise.all([...leaving.keys()].map((id) => commit(id)));
        await endSession();
        location.assign('/');
      } catch (error) {
        notify(`You’re still signed in. ${visits.failure(error)}`);
      }
    },
    changePassword: (current, password) => send('POST', '/api/account/password', { current, password }),
    tryCodesKey: (key, invite) => send('POST', '/api/codes-key', { key, invite }),
    useCodesKey: (code) => send('POST', '/api/codes-key/check', { code }),
    useCalendarKey: (key, invite) => send('POST', '/api/calendar-key', { key, invite }),
    booking: () => get('/api/booking'),
    saveBooking: (page) => send('PUT', '/api/booking', page),
    canRecordCalls: Boolean(navigator.mediaDevices?.getDisplayMedia) && !/Android|iPhone|iPad/.test(navigator.userAgent),
    /** Says that the recording which starts next is of a video call. */
    recordCallNext(on) { callNext = on; },
    speakersIn: (note) => speakersIn(note.diarised_text),
    async nameSpeakers(file, names) {
      const id = idOf(file);
      if (visits.working(id)) throw new Error('This note is still being written. Try again once it’s done.');
      await notes.change(id, (note) => nameSpeakers(note, names));
    },
    /** A draft for the patient. What the clinician typed for themselves stays out of it. */
    async followUp(file) {
      if (!me.notes) throw new Error('Drafts aren’t connected yet. Add the Anthropic key on your server to turn them on.');
      const note = await notes.read(idOf(file));
      if (!note?.summary && !note?.reports?.length) throw new Error('This note has no summary yet. Write the notes first, then try again.');
      return (await job('/api/followup', { json: { note: asText({ ...note, user_notes: '' }, false) } })).email;
    },
    /** Signs exactly the words on the screen. From then on the server keeps them as they are. */
    async sign(file, report, content, name) {
      const id = idOf(file);
      if (visits.working(id)) throw new Error('This note is still being written. Try again once it’s done.');
      await send('POST', `/api/sign/${encodeURIComponent(id)}`, { report, content, name });
      await notes.read(id);
    },
    async addAddendum(file, report, text, name) {
      const id = idOf(file);
      await send('POST', `/api/addendum/${encodeURIComponent(id)}`, { report, text, name });
      await notes.read(id);
    },
    /** What the note says that the visit doesn't, and what it leaves out. */
    async check(file, report) {
      if (!me.notes) throw new Error('Checking isn’t connected yet. Add the Anthropic key on your server to turn it on.');
      const note = await notes.read(idOf(file));
      const content = note?.reports?.find((r) => r.id === report)?.content;
      if (!content) throw new Error('This note isn’t here any more.');
      if (!words(note) && !note.user_notes?.trim()) throw new Error('This visit has no transcript to check the note against.');
      return (await job('/api/check', { json: { note: content, ...material(note) } })).findings;
    },
    second: {
      state: () => get('/api/second/state'),
      start: () => send('POST', '/api/second/new', {}),
      turnOn: async (code) => (await send('POST', '/api/second/on', { code })).codes,
      turnOff: (code) => send('POST', '/api/second/off', { code }),
    },
    health: () => get('/api/owner/health'),
    async deleteAccount(proof) {
      await send('POST', '/api/account/delete', me.codes ? { email: proof } : { password: proof });
      location.assign('/');
    },
    access: async () => (await get('/api/account/access')).access,
    async exportAll() {
      download('sevawell-notes.json', JSON.stringify(await listed(true), null, 2));
    },
  };
}
