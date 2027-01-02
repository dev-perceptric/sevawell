/**
 * A copy of each recording on this device, until its words are saved. A browser that crashes, or a laptop that runs
 * out of battery, would otherwise take the whole visit with it.
 *
 * Everything in it is encrypted with a key that only a signed-in page gets from the server, and that is never saved
 * here. So the next person at this computer finds nothing they can open.
 */
const NAME = 'sevawell-recordings';
const KEEP = 7 * 24 * 60 * 60 * 1000;

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const finished = (work) => new Promise((resolve, reject) => {
  work.oncomplete = () => resolve();
  work.onerror = () => reject(work.error);
  work.onabort = () => reject(work.error ?? new Error('aborted'));
});

let opening = null;
function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('recordings', { keyPath: 'id' });
      request.result.createObjectStore('parts', { keyPath: ['id', 'n'] });
    };
    request.onsuccess = () => {
      // Another tab may have a newer Sevawell that changes this store.
      request.result.onversionchange = () => { request.result.close(); opening = null; };
      resolve(request.result);
    };
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

/** `person` is an account's id and `readKey` asks the server for the key, in base64. */
export function safe(person, readKey) {
  // Without locks a recording that goes on in another tab looks like one that was lost.
  const supported = Boolean(globalThis.indexedDB && globalThis.crypto?.subtle && globalThis.navigator?.locks);
  let asking = null;
  const key = () => {
    asking ??= readKey().then((text) => crypto.subtle.importKey('raw', Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']))
      .catch((error) => { asking = null; throw error; });
    return asking;
  };
  /** Without a connection the key comes later. The parts wait for it, in memory, as the recording itself does. */
  async function patientKey(wanted) {
    for (;;) {
      try {
        return await key();
      } catch (error) {
        if (!wanted()) throw error;
        await new Promise((resolve) => { setTimeout(resolve, 5000); });
      }
    }
  }
  const place = (id, n) => new TextEncoder().encode(`${person}/${id}/${n}`);
  async function lock(id, n, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: place(id, n) }, await key(), bytes) };
  }
  const unlock = async (id, n, { iv, data }) => crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: place(id, n) }, await key(), data);

  async function remove(id) {
    const db = await database();
    const work = db.transaction(['recordings', 'parts'], 'readwrite');
    work.objectStore('recordings').delete(id);
    work.objectStore('parts').delete(IDBKeyRange.bound([id, 0], [id, Infinity]));
    await finished(work);
  }

  /** Starts a copy, or takes over one that was lost (`again`). Never throws and never holds up a recording: without room or a key there is simply no copy. */
  function open(id, about, { again = false } = {}) {
    let works = supported;
    let parts = 0;
    let facts = about;
    let waiting = 0;
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    // Held for as long as this page lives, so another tab can tell a recording that goes on from one that was lost.
    if (supported) {
      void navigator.locks.request(`sevawell-copy-${id}`, () => released).catch(() => {});
    }
    let line = Promise.resolve();
    const next = (work) => {
      waiting += 1;
      line = line.then(async () => {
        if (!works) return;
        await patientKey(() => works);
        if (works) await work();
      }).catch(() => { works = false; }).finally(() => { waiting -= 1; });
      return line;
    };
    const write = () => next(async () => {
      const sealed = await lock(id, 'about', new TextEncoder().encode(JSON.stringify(facts)));
      const db = await database();
      const work = db.transaction('recordings', 'readwrite');
      work.objectStore('recordings').put({ id, person, at: Date.now(), ...sealed });
      await finished(work);
    });
    if (!again) void write();
    return {
      add(blob) {
        const n = parts;
        parts += 1;
        void next(async () => {
          const sealed = await lock(id, n, await blob.arrayBuffer());
          const db = await database();
          const work = db.transaction('parts', 'readwrite');
          work.objectStore('parts').put({ id, n, ...sealed });
          await finished(work);
        });
      },
      /** What it belongs to, for example the note it became. */
      about(changes) { facts = { ...facts, ...changes }; return write(); },
      /** Whether all of it is on this device. */
      get whole() { return works && waiting === 0; },
      /** Stops looking after it. It stays on the device, and another look can find it. */
      release() { release(); },
      async drop() {
        works = false;
        await line;
        if (supported) await remove(id).catch(() => {});
        release();
      },
    };
  }

  /** Recordings of this person that no open page is looking after any more. */
  async function lost() {
    if (!supported) return [];
    const db = await database();
    const all = await done(db.transaction('recordings').objectStore('recordings').getAll());
    const held = new Set(((await navigator.locks.query()).held ?? []).map((l) => l.name));
    const found = [];
    for (const row of all) {
      if (Date.now() - row.at > KEEP) await remove(row.id);
      else if (row.person === person && !held.has(`sevawell-copy-${row.id}`)) {
        try {
          const about = JSON.parse(new TextDecoder().decode(await unlock(row.id, 'about', row)));
          found.push({ id: row.id, at: row.at, about });
        } catch (error) {
          // Only a wrong key or damage. Without a connection the key never comes, and the copy has to stay.
          if (error?.name === 'OperationError') await remove(row.id);
          else throw error;
        }
      }
    }
    return found;
  }

  /** Puts the sound of a lost recording together again. A damaged part ends it there. */
  async function sound(id, type) {
    const db = await database();
    const rows = await done(db.transaction('parts').objectStore('parts').getAll(IDBKeyRange.bound([id, 0], [id, Infinity])));
    const parts = [];
    for (const [at, row] of rows.entries()) {
      if (row.n !== at) break;
      try {
        parts.push(await unlock(id, row.n, row));
      } catch {
        break;
      }
    }
    // The recorder hands over one part a second.
    return { sound: new Blob(parts, { type }), seconds: parts.length };
  }

  if (supported) void key().catch(() => {});
  return { open, lost, sound };
}
