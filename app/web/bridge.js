/**
 * Stands in for Electron's main process on app.sevawell.com. It reuses the desktop app's own
 * preload.js and the mock from its tests, then answers with a sample clinic. Nothing is sent
 * anywhere, and a reload starts again.
 */
import './buffer.js';
import { broadcast, ipcMain, ipcRenderer } from 'electron';
import { install } from '../e2e-mock-ipc.js';
import { answer } from './answers.js';
import { download, printNote } from './print.js';
import { FOLDERS, sessions } from './sessions.js';
import { visit } from './visit.js';

// A phone has no room for the sidebar beside a note, so it starts closed there.
if (window.innerWidth < 760 && sessionStorage.getItem('steno-sidebar-collapsed') === null) {
  sessionStorage.setItem('steno-sidebar-collapsed', 'true');
}

const handle = ipcMain.handle;
const on = ipcMain.on;
install({ ipcMain });
const allTemplates = ipcRenderer.invoke('list-templates');

const notes = sessions();
const folders = [...FOLDERS];
const find = (file) => notes.find((n) => n.session_info.summary_file === file);
const CLINICAL = /^(soap-note|initial-assessment|progress-note|referral-letter|patient-instructions|slp-.*|home-practice)$/;
const noDocuments = async () => {
  notify('This demo can’t read your own documents. In the desktop app, you can attach one and ask about it.');
  return { success: true, cancelled: true, attachments: [], errors: [] };
};
const no = (error) => async () => ({ success: false, error });

const ours = {
  'list-meetings': async () => ({ success: true, meetings: structuredClone(notes) }),
  'get-meeting': async (_e, file) => {
    const meeting = find(file);
    return meeting ? { success: true, meeting: structuredClone(meeting) } : { success: false, error: 'Session not found' };
  },
  'list-folders': async () => ({ success: true, folders: [...folders] }),
  // The clinical templates only. The desktop app also has a few for meetings.
  'list-templates': async () => {
    const all = await allTemplates;
    const templates = all.templates.filter((x) => CLINICAL.test(x.id));
    return { ...all, templates, default_template_id: 'soap-note' };
  },
  'set-active-report': async (_e, file, id) => {
    const meeting = find(file);
    if (meeting) meeting.active_report = id && id !== 'standard' ? id : undefined;
    return { success: true };
  },
  'delete-meeting': async (_e, meeting) => {
    const at = notes.indexOf(find(meeting?.session_info?.summary_file));
    if (at >= 0) notes.splice(at, 1);
    return { success: true };
  },
  'create-folder': async (_e, name, color) => {
    const folder = { id: `f-${Date.now()}`, name, color: color || '#1f7a68', icon: 'folder', order: folders.length };
    folders.push(folder);
    return { success: true, folder };
  },
  ...visit({
    send: broadcast,
    started: () => notify('This is a made-up visit, and your microphone is off. Press Stop whenever you like to see the note.'),
    save: (note) => {
      const at = notes.indexOf(find(note.session_info.summary_file));
      if (at >= 0) notes.splice(at, 1);
      notes.unshift(note);
    },
  }),
  'chat-attachment-pick': noDocuments,
  'chat-attachment-add': noDocuments,
  'export-note-pdf': async (_e, filename, html) => {
    await printNote(html, filename);
    return { success: true };
  },
  'export-transcript': async (_e, filename, text) => {
    download(filename, text);
    return { success: true };
  },
  'generate-report-meeting': no('This demo has ready-made notes only, so it cannot write a new one.'),
};
for (const [channel, fn] of Object.entries(ours)) handle(channel, fn);

/** The desktop app shows this as a system notification. A page has none, so it says it here. */
function notify(message) {
  document.querySelector('[data-demo-notice]')?.remove();
  const notice = Object.assign(document.createElement('p'), { textContent: message });
  notice.dataset.demoNotice = '';
  notice.setAttribute('role', 'status');
  notice.style.cssText = 'position:fixed;z-index:99;top:64px;right:16px;max-width:min(330px,calc(100vw - 32px));padding:14px 18px;border-radius:14px;background:var(--fg-1);color:var(--fg-inverse);font-size:14px;box-shadow:var(--shadow-lg)';
  document.body.append(notice);
  setTimeout(() => notice.remove(), 7000);
}
on('recording-capture-error', (_event, message) => notify(message));

function reply({ sender }, queryId, question, file) {
  const text = answer(String(question ?? ''), file ? [find(file)].filter(Boolean) : notes);
  text.split(/(?<= )/).forEach((chunk, i, all) => setTimeout(() => {
    sender.send('query-chunk', { queryId, chunk });
    if (i === all.length - 1) sender.send('query-done', { queryId, success: true });
  }, 350 + i * 22));
}
on('query-transcript-stream', (event, id, file, question) => reply(event, id, question, file));
on('chat-global-stream', (event, id, question) => reply(event, id, question));
on('chat-context-stream', (event, id, request) => reply(event, id, request?.question, request?.file));

// Last, because the interface starts as soon as this exists. A require, so that it runs here and not first.
require('../preload.js');
