import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sound = new Blob(['abc']);
let recorder;
vi.mock('./recorder.js', () => ({ microphoneProblem: () => 'blocked', record: vi.fn(async () => recorder) }));
vi.mock('./live.js', () => ({ live: vi.fn(() => ({ sound() {}, stop() {} })) }));

const { live } = await import('./live.js');
const { records } = await import('./records.js');
const { visits: make } = await import('./visits.js');

/** A small stand-in for web/server: records with versions, and the AI's answers. */
function server() {
  const saved = new Map();
  const state = { saved, online: true, speech: true, ai: true, sent: [] };
  const lines = (body) => new Response(`${JSON.stringify(body)}\n`);
  const no = (status, detail) => new Response(JSON.stringify({ detail }), { status });
  vi.stubGlobal('fetch', vi.fn(async (path, { method, body }) => {
    if (!state.online) throw new TypeError('offline');
    state.sent.push(path);
    if (path.startsWith('/api/audio/')) return new Response('{}');
    if (path.startsWith('/api/transcribe')) return state.speech ? lines({ type: 'done', turns: [{ speaker: 'A', text: 'Hello.', start: 2 }] }) : lines({ type: 'error', message: 'No speech.' });
    if (path === '/api/overview') return state.ai ? lines({ type: 'done', overview: { title: 'Knee review', summary: 'Short.', key_points: [], action_items: [] } }) : lines({ type: 'error', message: 'No AI.' });
    if (path === '/api/note') return state.ai ? lines({ type: 'done', content: '## Plan' }) : lines({ type: 'error', message: 'No AI.' });
    const id = path.split('/').at(-1);
    const current = saved.get(id);
    if (method === 'GET') return current ? new Response(JSON.stringify(current)) : no(404, 'Gone');
    if (current && state.failSaves > 0 && state.sent.some((p) => p.startsWith('/api/transcribe'))) {
      state.failSaves -= 1;
      return no(500, 'Down');
    }
    const next = JSON.parse(body);
    if (next.version !== (current?.version ?? 0)) return no(409, 'Changed');
    saved.set(id, { version: next.version + 1, body: next.body });
    return new Response(JSON.stringify({ version: next.version + 1 }));
  }));
  return state;
}

const formats = {
  usual: async () => 'soap-note', notice: () => 'Check it.', request: (f) => ({ template: f.id }),
  all: async () => [{ id: 'soap-note', name: 'SOAP' }],
};
let world, app, events, said;
const only = () => [...world.saved.values()][0].body;
const finished = () => vi.waitFor(() => expect(events.filter(([name]) => name === 'processing-complete')).toHaveLength(1));

beforeEach(() => {
  recorder = { seconds: () => 12, level: () => 0, paused: false, pause() {}, resume() {}, stop: async () => sound };
  world = server();
  events = [];
  said = [];
  app = make({ notes: records('note'), formats, broadcast: (...e) => events.push(e), notify: (m) => said.push(m), can: () => ({ notes: true, speech: true }) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a visit', () => {
  it('is written down, named and saved', async () => {
    await app.start('Note');
    app.typed('Note', 'Uses a stick');
    const { summaryFile } = await app.stop();
    await finished();
    const note = only();
    expect(note.session_info).toMatchObject({ summary_file: summaryFile, name: 'Knee review', processing: false, notes_generated: true, duration_seconds: 12 });
    expect(note).toMatchObject({ user_notes: 'Uses a stick', diarised_text: '[00:02] [Speaker A] Hello.', summary: 'Short.' });
    expect(note.reports[0].content).toContain('Check it.');
    expect(app.unsaved).toBe(false);
  });

  it('keeps the recording when it cannot be written down, and can try again', async () => {
    world.speech = false;
    await app.start('Note');
    live.mock.lastCall[0].onSegment({ text: 'Hel', start: 1, end: 2, isFinal: true, speaker: 'You' });
    const { summaryFile } = await app.stop();
    await finished();
    const id = summaryFile.replace('_summary.md', '');
    expect(only().session_info).toMatchObject({ transcription_failed: true, processing: false });
    expect(only().transcript).toContain('Hel');
    expect(app.hasSound(id)).toBe(true);
    expect(app.unsaved).toBe(true);
    world.speech = true;
    await app.again(id);
    expect(only().session_info).toMatchObject({ transcription_failed: false, name: 'Knee review' });
    expect(app.unsaved).toBe(false);
  });

  it('keeps the transcript when the AI fails', async () => {
    world.ai = false;
    await app.start('Note');
    await app.stop();
    await finished();
    expect(only().session_info).toMatchObject({ processing: false, notes_generated: false, transcription_failed: false });
    expect(only().transcript).toContain('Hello.');
    expect(said).toEqual(['No AI.']);
  });

  it('is saved later when the connection was gone at Stop', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await app.start('Note');
    world.online = false;
    expect(await app.stop()).toEqual({});
    expect(app.unsaved).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(world.saved.size).toBe(0);
    world.online = true;
    await vi.advanceTimersByTimeAsync(5000);
    await finished();
    expect(only().session_info.name).toBe('Knee review');
  });

  it('keeps the words until they are saved, and does not pay for them twice', async () => {
    await app.start('Note');
    world.failSaves = 1; // the save right after the transcript
    const { summaryFile } = await app.stop();
    await finished();
    const id = summaryFile.replace('_summary.md', '');
    expect(app.unsaved).toBe(true);
    await expect(app.start('Note', summaryFile)).rejects.toThrow('isn’t written down yet');
    await app.again(id);
    expect(only().transcript).toContain('Hello.');
    expect(world.sent.filter((p) => p.startsWith('/api/transcribe'))).toHaveLength(1);
  });

  it('warns before closing while the first save is still on its way', async () => {
    await app.start('Note');
    const stopped = app.stop();
    expect(app.unsaved).toBe(true);
    await stopped;
    await finished();
  });

  it('goes on in the same note, whose text stays as it was', async () => {
    await app.start('Note');
    const { summaryFile } = await app.stop();
    await finished();
    events.length = 0;
    await app.start('Knee review', summaryFile);
    await app.stop();
    await finished();
    const note = only();
    expect(world.saved.size).toBe(1);
    expect(note.diarised_text).toMatch(/Hello\.\n\n--- Resumed \d\d:\d\d ---\n\n\[00:02\] \[Speaker A\] Hello\./);
    expect(note.session_info).toMatchObject({ notes_stale: true, processing: false, duration_seconds: 24 });
    expect(note.reports).toHaveLength(1);
  });
});

it('makes a change again on top of what another window saved', async () => {
  const [here, there] = [records('note'), records('note')];
  await here.change('n', (b) => { b.a = 1; }, {});
  await there.change('n', (b) => { b.b = 2; });
  await here.change('n', (b) => { b.a = 3; });
  expect(world.saved.get('n').body).toEqual({ a: 3, b: 2 });
});
