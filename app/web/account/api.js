/** Requests to Sevawell's own server (web/server). Nothing here talks to anybody else. */

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let user = '';
/** Says on every request whose page this is. The server refuses it if somebody else has signed in. */
export const actAs = (id) => { user = id; };
let signInAgain = async () => { throw new ApiError(401, 'Please sign in.'); };
/** What to wait for when the sign-in has run out. The request is then sent once more. */
export const whenSignedOut = (fn) => { signInAgain = fn; };

async function problem(response) {
  const detail = await response.json().then((body) => body.detail, () => null);
  if (typeof detail === 'string') return detail;
  return response.status === 422 ? 'Something in this isn’t filled in the right way.' : 'The server couldn’t do this. Please try again.';
}

export async function call(path, { method = 'GET', json, body, signal, ask = true, keepalive = false, headers } = {}) {
  for (let tries = 0; ; tries += 1) {
    let response;
    try {
      response = await fetch(path, {
        method, signal, keepalive, credentials: 'same-origin',
        headers: { ...(user && { 'X-Sevawell-User': user }), ...(json !== undefined && { 'Content-Type': 'application/json' }), ...headers },
        ...(json !== undefined && { body: JSON.stringify(json) }),
        ...(body !== undefined && { body }),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0, 'Sevawell can’t reach the server. Check your internet connection, then try again.');
    }
    if (response.ok) return response;
    if (response.status === 401 && ask && tries < 3) {
      await signInAgain();
      continue;
    }
    throw new ApiError(response.status, await problem(response));
  }
}

export const get = async (path, options) => (await call(path, options)).json();
export const send = async (method, path, json, options) => (await call(path, { method, json, ...options })).json();

const PART = 2 * 1024 * 1024;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Sends a recording in parts, so a slow connection only ever has to finish a small one. */
export async function sendSound(sound) {
  for (let again = 0; ; again += 1) {
    const id = crypto.randomUUID();
    try {
      for (let part = 0; part * PART < sound.size; part += 1) {
        for (let tries = 0; ; tries += 1) {
          try {
            await call(`/api/audio/${id}/${part}`, { method: 'PUT', body: sound.slice(part * PART, (part + 1) * PART) });
            break;
          } catch (error) {
            if (![0, 408, 502, 503, 504].includes(error.status) || tries >= 4) throw error;
            await wait(1000 * 2 ** tries);
          }
        }
      }
      return id;
    } catch (error) {
      // The server restarted halfway, so it has nothing of the first parts.
      if (error.status !== 409 || again >= 2) throw error;
    }
  }
}

/** The server answers long jobs one line at a time. Resolves with the last line, "done". */
export async function job(path, options, onText = () => {}) {
  const response = await call(path, { method: 'POST', ...options });
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    let part;
    try {
      part = await reader.read();
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new ApiError(0, 'The connection was lost before this finished. Please try again.');
    }
    if (part.done) throw new ApiError(0, 'The connection was lost before this finished. Please try again.');
    rest += part.value;
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line);
      if (event.type === 'text') onText(event.text);
      if (event.type === 'error') throw new ApiError(502, event.message);
      if (event.type === 'done') return event;
    }
  }
}
