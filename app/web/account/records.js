/**
 * The records this person has saved on the server. Every change is made to the newest version:
 * if another window saved first, the change is made again on top of what that window saved.
 */
import { ApiError, call, get, send } from './api.js';

export function records(kind) {
  const saved = new Map(); // id → { version, body }, only for records read in full
  const turns = new Map(); // id → the last change, so changes to one record wait for each other
  const at = (id) => `/api/records/${kind}/${encodeURIComponent(id)}`;

  async function read(id) {
    try {
      const { version, body } = await get(at(id));
      saved.set(id, { version, body });
      return structuredClone(body);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        saved.delete(id);
        return null;
      }
      throw error;
    }
  }

  /** `edit` changes the body it is given. It may run more than once. `initial` allows a new record. */
  function change(id, edit, initial) {
    const work = async () => {
      for (let tries = 0; ; tries += 1) {
        if (!saved.has(id)) await read(id);
        const current = saved.get(id);
        if (!current && initial === undefined) throw new ApiError(404, 'This note isn’t here any more.');
        const body = structuredClone(current?.body ?? initial);
        edit(body);
        try {
          const { version } = await send('PUT', at(id), { version: current?.version ?? 0, body });
          saved.set(id, { version, body });
          return structuredClone(body);
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 409 || tries >= 5) throw error;
          saved.delete(id);
        }
      }
    };
    const next = (turns.get(id) ?? Promise.resolve()).then(work, work);
    turns.set(id, next);
    void next.catch(() => {}).finally(() => { if (turns.get(id) === next) turns.delete(id); });
    return next;
  }

  return {
    read,
    change,
    async list(full = false) {
      return (await get(`/api/records/${kind}${full ? '?full=true' : ''}`)).records.map((r) => r.body);
    },
    async remove(id, options) {
      saved.delete(id);
      await call(at(id), { method: 'DELETE', ...options });
    },
  };
}
