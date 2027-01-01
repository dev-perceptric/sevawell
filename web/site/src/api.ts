export type Turn = { speaker: string; text: string };
export type Sample = {
  id: string; title: string; about: string; quote: string;
  speakers: Record<string, string>; turns: Turn[]; notes: Record<string, string>;
};
export type Status = {
  notes: boolean; speech: boolean; unlocked: boolean; notice: string;
  templates: { id: string; name: string }[]; samples: Sample[];
};
type Event =
  | { type: 'working' }
  | { type: 'text'; text: string }
  | { type: 'done'; turns?: Turn[]; content?: string }
  | { type: 'error'; message: string };

const OFFLINE = 'Sevawell could not be reached. Check your connection and try again.';

export class ApiError extends Error {
  constructor(message: string, readonly status = 0) { super(message); }
}

export async function call(url: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError(OFFLINE);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === 'string' ? body.detail : 'Something went wrong. Try again.';
    throw new ApiError(detail, response.status);
  }
  return response;
}

/** Reads one JSON event per line until the server says it is done. */
async function follow(response: Response, signal?: AbortSignal, onText?: (text: string) => void) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split('\n');
      rest = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line) as Event;
        if (event.type === 'text') onText?.(event.text);
        if (event.type === 'error') throw new ApiError(event.message);
        if (event.type === 'done') return event;
      }
    }
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error;
  }
  throw new ApiError('The connection dropped before this finished. Try again.');
}

export const json = (body: unknown, signal?: AbortSignal): RequestInit => ({
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal,
});

export const getStatus = async (): Promise<Status> => (await call('/api/status')).json();
export const unlock = (passcode: string) => call('/api/unlock', json({ passcode }));

export async function transcribe(audio: Blob, signal: AbortSignal): Promise<Turn[]> {
  const response = await call('/api/transcribe?made_up=true', {
    method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: audio, signal,
  });
  return (await follow(response, signal)).turns!;
}

export async function writeNote(
  template: string, transcript: string, ownNotes: string, signal: AbortSignal, onText: (text: string) => void,
): Promise<string> {
  const body = { template, transcript, own_notes: ownNotes, made_up: true };
  return (await follow(await call('/api/note', json(body, signal)), signal, onText)).content!;
}
