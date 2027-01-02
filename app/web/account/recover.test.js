import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let recorder, give;
vi.mock('./recorder.js', () => ({ microphoneProblem: () => 'blocked', record: vi.fn(async ({ onPart }) => { give = onPart; return recorder; }) }));
vi.mock('./live.js', () => ({ live: vi.fn(() => ({ sound() {}, stop() {} })) }));

const { records } = await import('./records.js');
const { nameSpeakers } = await import('./speakers.js');
const { visits } = await import('./visits.js');

let saved, speech, asked, said, device, online;
const note = (reports = []) => ({ session_info: { name: 'Knee', summary_file: 'n1_summary.md', processing: true }, diarised_text: 'Earlier', reports });

/** Stands in for safe.js: what would be on the device. The real one is used in the browser test. */
function copies() {
  const held = new Set();
  const open = (id, about, { again = false } = {}) => {
    held.add(id);
    if (!again) device.set(id, { about, parts: [] });
    return {
      add: (part) => device.get(id)?.parts.push(part),
      about: async (changes) => { if (device.has(id)) Object.assign(device.get(id).about, changes); },
      get whole() { return device.has(id); },
      release: () => { held.delete(id); },
      drop: async () => { device.delete(id); held.delete(id); },
    };
  };
  return {
    open,
    lost: async () => [...device].filter(([id]) => !held.has(id)).map(([id, { about }]) => ({ id, about: structuredClone(about) })),
    sound: async (id) => ({ sound: new Blob(device.get(id).parts), seconds: device.get(id).parts.length }),
  };
}
const open = (can = { speech: true, notes: false }) => visits({
  notes: records('note'), formats: { usual: async () => 'soap', notice: () => '', all: async () => [] },
  broadcast() {}, notify: (text) => said.push(text), can: () => can, copies: copies(),
});

beforeEach(() => {
  [saved, device, asked, said, speech, online] = [new Map(), new Map(), 0, [], true, true];
  recorder = { seconds: () => 12, level: () => 0, pause() {}, resume() {}, stop: async () => new Blob(['abc']) };
  vi.stubGlobal('fetch', vi.fn(async (path, { method, body }) => {
    if (!online) throw new TypeError('offline');
    if (path.startsWith('/api/audio/')) return new Response('{}');
    if (path.startsWith('/api/transcribe')) {
      asked += 1;
      return new Response(JSON.stringify(speech ? { type: 'done', turns: [{ speaker: 'A', text: 'Hello.', start: 2 }] } : { type: 'error', message: 'No speech.' }) + '\n');
    }
    const id = path.split('/').at(-1);
    if (method === 'GET') return saved.has(id) ? new Response(JSON.stringify(saved.get(id))) : new Response('{}', { status: 404 });
    const next = JSON.parse(body);
    saved.set(id, { version: next.version + 1, body: next.body });
    return new Response(JSON.stringify({ version: next.version + 1 }));
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('keeps a copy while recording and lets go of it once the words are saved', async () => {
  const app = open();
  await app.start('Knee');
  give(new Blob(['a'], { type: 'audio/webm' }));
  app.typed('Knee', 'Uses a stick');
  const [copy] = device.values();
  expect(copy).toMatchObject({ about: { name: 'Knee', type: 'audio/webm', typed: 'Uses a stick' }, parts: [expect.any(Blob)] });
  await app.stop();
  await vi.waitFor(() => expect(device.size).toBe(0));
});

it('makes a note from a recording that a crash cut off', async () => {
  device.set('rec-1', { about: { name: 'Note', typed: 'Uses a stick', type: 'audio/webm' }, parts: [new Blob(['a']), new Blob(['b'])] });
  await open().recover();
  const [{ body }] = saved.values();
  expect(body).toMatchObject({ session_info: { name: 'Recovered recording', processing: false, duration_seconds: 2 }, user_notes: 'Uses a stick' });
  expect(body.transcript).toContain('Hello.');
  expect(device.size).toBe(0);
});

it('finishes the note a recording belongs to, without paying twice', async () => {
  saved.set('n1', { version: 1, body: note() });
  const about = { name: 'Knee', note: 'n1', before: 'Earlier', append: { words: 'Earlier', divider: '---', typed: '', hadNotes: false } };
  device.set('rec-1', { about, parts: [new Blob(['a'])] });
  await open().recover();
  expect(saved.get('n1').body.transcript).toMatch(/^Earlier\n\n---\n\n.*Hello\.$/);
  // Closed in the moment between saving the words and letting go of the copy.
  device.set('rec-1', { about, parts: [new Blob(['a'])] });
  await open().recover();
  expect([asked, device.size]).toEqual([1, 0]);
});

it('keeps what was added to the note after the recording', async () => {
  for (const [now, whole] of [['Live A\n\nAdded B', /^.*Hello\.\n\nAdded B$/], ['Renamed A\n\nAdded B', /^Renamed A\n\nAdded B\n\n--- Resumed .* ---\n\n.*Hello\.$/]]) {
    saved.set('n1', { version: 1, body: { ...note([{ id: 'r1', content: 'x' }]), diarised_text: now } });
    device.set('rec-1', { about: { name: 'Knee', note: 'n1', before: 'Live A', heard: 'Live A', append: null }, parts: [new Blob(['a'])] });
    await open({ speech: true, notes: true }).recover();
    expect(saved.get('n1').body.transcript).toMatch(whole);
    expect(saved.get('n1').body.session_info.notes_stale).toBe(true);
  }
});

it('tries again after a lost connection', async () => {
  saved.set('n1', { version: 1, body: note() });
  device.set('rec-1', { about: { name: 'Knee', note: 'n1' }, parts: [new Blob(['a'])] });
  const app = open();
  online = false;
  await app.recover();
  online = true;
  await app.recover();
  expect([asked, device.size]).toEqual([1, 0]);
});

it('leaves a note alone while somebody records more into it', async () => {
  saved.set('n1', { version: 1, body: note() });
  const app = open();
  await app.start('Knee', 'n1_summary.md');
  device.set('rec-old', { about: { name: 'Knee', note: 'n1', before: 'Earlier', append: null }, parts: [new Blob(['a'])] });
  await app.recover();
  expect(asked).toBe(0);
  await app.stop();
  await vi.waitFor(() => expect(device.size).toBe(1));
  await vi.waitFor(() => expect(app.busy).toBe(false));
  await app.recover();
  expect([asked, device.size]).toEqual([2, 0]);
  expect(saved.get('n1').body.transcript.match(/Hello\./g)).toHaveLength(2);
  expect(saved.get('n1').body.transcript).toContain('Earlier');
});

it('drops the recording of a deleted note', async () => {
  device.set('rec-1', { about: { name: 'Knee', note: 'gone' }, parts: [new Blob(['a'])] });
  await open().recover();
  expect([asked, device.size, saved.size]).toEqual([0, 0, 0]);
});

it('keeps a recording that can’t be written down, but stops trying by itself', async () => {
  speech = false;
  device.set('rec-1', { about: { name: 'Knee' }, parts: [new Blob(['a'])] });
  for (let i = 0; i < 5; i += 1) await open().recover();
  expect([asked, device.size, saved.size]).toEqual([3, 1, 1]);
  const app = open();
  await app.recover();
  const [id] = saved.keys();
  expect(app.hasSound(id)).toBe(true);
  speech = true;
  await app.again(id);
  expect(device.size).toBe(0);
  expect(saved.get(id).body.transcript).toContain('Hello.');
});

it('leaves a signed report alone', () => {
  const signed = { id: 'r1', content: 'Speaker A is well', signed: { name: 'Ana', at: 1 } };
  const body = { ...note([signed, { id: 'r2', content: 'Speaker A is well' }]), session_info: {}, diarised_text: '[00:01] [Speaker A] Hi' };
  nameSpeakers(body, { 'Speaker A': 'Maya' });
  expect(body.reports.map((r) => r.content)).toEqual(['Speaker A is well', 'Maya is well']);
});
