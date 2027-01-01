/**
 * Documents somebody asks about in a chat. The server reads the text. It is saved, encrypted, once the
 * chat it belongs to is saved, and deleted with that chat. The file itself is never kept.
 */
import { call } from './api.js';

const MOST = 10 * 1024 * 1024;
const at = (id) => `file-${id}`;
/** The ids of every document that these chats hold. */
export const held = (sessions) => new Set((sessions ?? []).flatMap((chat) => chat.messages ?? []).flatMap((m) => m.attachments ?? []).map((a) => a.id));

/**
 * Notes which chat each document belongs to, and returns the documents whose chat is gone. A message that is
 * missing says nothing: another window may not have seen it yet.
 */
export function settleFiles(body) {
  const chats = new Set(body.sessions.map((chat) => chat.id));
  const files = { ...body.files };
  for (const chat of body.sessions) for (const id of held([chat])) files[id] = chat.id;
  const gone = Object.keys(files).filter((id) => !chats.has(files[id]));
  for (const id of gone) delete files[id];
  body.files = files;
  return gone;
}

export function documents(docs) {
  const fresh = new Map(); // id → text that no saved chat holds yet

  async function add(file) {
    if (file.size > MOST) throw new Error('Files up to 10 MB can be attached.');
    const answer = await call('/api/document', { method: 'POST', body: file, headers: { 'X-Sevawell-File': encodeURIComponent(file.name) } });
    const { text, name, kind, chars, truncated } = await answer.json();
    const id = `att-${crypto.randomUUID()}`;
    fresh.set(id, text);
    return { id, name, kind, chars, truncated };
  }

  async function text(id) {
    return fresh.get(id) ?? (await docs.read(at(id)))?.text ?? null;
  }

  return {
    text,
    async addAll(files) {
      const attachments = [];
      const errors = [];
      for (const file of files) {
        try {
          attachments.push(await add(file));
        } catch (error) {
          errors.push({ name: file.name, code: 'unreadable', error: error.message });
        }
      }
      return { attachments, errors };
    },
    /** A card that was taken away before it was sent. One in a saved chat stays until that chat goes. */
    forget: (id) => fresh.delete(id),
    /** Before the chats that hold them, so a saved chat never points at a text that is missing. */
    async keep(sessions) {
      for (const id of held(sessions)) {
        if (!fresh.has(id)) continue;
        const words = fresh.get(id);
        await docs.change(at(id), (body) => { body.text = words; }, {});
        fresh.delete(id);
      }
    },
    async drop(ids) {
      for (const id of ids) await docs.remove(at(id)).catch(() => {});
    },
    /** What goes to the AI. `room` is how many letters all of them may have together. */
    async forQuestion(attachments, room) {
      const share = Math.floor(room / Math.max(1, attachments.length));
      return Promise.all(attachments.map(async ({ id, name, truncated }) => {
        const all = await text(id);
        if (!all) throw new Error(`${name} isn’t here any more. Attach it again, please.`);
        return { title: name, text: all.slice(0, share), cut: Boolean(truncated) || all.length > share };
      }));
    },
  };
}
