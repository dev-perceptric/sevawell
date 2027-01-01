// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { documents, settleFiles } from './documents.js';
import { fromFile, toFile } from './notefile.js';
import { nameSpeakers, speakersIn } from './speakers.js';

const TEXT = '[00:01] [Speaker A] How is the knee?\n[00:05] [Speaker B] Better, Speaker A said so.\n[1:02:03] [Speaker A] Good.';

describe('speakers', () => {
  it('finds each one once, and leaves live labels alone', () => {
    expect(speakersIn(TEXT)).toEqual(['Speaker A', 'Speaker B']);
    expect(speakersIn('[00:01] [You] Hi\n[00:02] [Others] Hi')).toEqual([]);
    expect(speakersIn(undefined)).toEqual([]);
    const begun = performance.now();
    speakersIn('\n'.repeat(1_000_000));
    expect(performance.now() - begun).toBeLessThan(1000);
  });

  it('names them in the whole note', () => {
    const note = { diarised_text: TEXT, transcript: TEXT, summary: 'Speaker B is better. Speaker AB is somebody else.', action_items: ['Speaker A calls'],
      discussion_areas: [{ title: 'Speaker B', analysis: 'x' }], reports: [{ id: 'Speaker A', content: '**Speaker A**: ok' }] };
    nameSpeakers(note, { 'Speaker A': ' Dr. [Lee]\n$& ', 'Speaker B': '' });
    expect(speakersIn(note.diarised_text)).toEqual(['Dr. Lee $&', 'Speaker B']);
    expect(note.diarised_text).toContain('[00:05] [Speaker B] Better, Speaker A said so.');
    expect(note.summary).toBe('Speaker B is better. Speaker AB is somebody else.');
    expect(note.action_items).toEqual(['Dr. Lee $& calls']);
    expect(note.reports[0]).toEqual({ id: 'Speaker A', content: '**Dr. Lee $&**: ok' });
  });

  it('can swap two names, and never rewrites an ordinary word', () => {
    const note = { diarised_text: TEXT, summary: 'Speaker A asked Speaker B.' };
    nameSpeakers(note, { 'Speaker A': 'Speaker B', 'Speaker B': 'Speaker A' });
    expect(note.summary).toBe('Speaker B asked Speaker A.');
    nameSpeakers(note, { 'Speaker A': 'Patient' });
    note.summary = 'The Patient is well.';
    nameSpeakers(note, { Patient: 'Ana' });
    expect([note.summary, speakersIn(note.diarised_text)]).toEqual(['The Patient is well.', ['Speaker B', 'Ana']]);
  });
});

describe('note files', () => {
  const note = { session_info: { name: 'Knee: a/b', processed_at: '2027-01-04T09:00:00.000Z', duration_seconds: 60, summary_file: 'old' }, transcript: 't', diarised_text: TEXT,
    is_diarised: true, summary: 's', key_points: ['k'], user_notes: 'mine', folders: ['f'], secret: 'x', reports: [{ id: 'r', template_name: 'SOAP', content: 'c' }] };
  const open = (text) => fromFile(new File([text], 'x.sevawell'), { id: 'new', summaryFile: 'new-file' });

  it('goes out and comes back as a new note, without its folders', async () => {
    const saved = toFile(note);
    expect(saved.filename).toBe('Knee a b.sevawell');
    expect(saved.text).not.toContain('secret');
    const back = await open(saved.text);
    expect(back).toMatchObject({ transcript: 't', user_notes: 'mine', is_diarised: true, key_points: ['k'], folders: [] });
    expect(back.session_info).toMatchObject({ name: 'Knee: a/b', summary_file: 'new-file', processed_at: note.session_info.processed_at, notes_generated: true });
    expect(back.active_report).toBe(back.reports[0].id);
  });

  it('refuses anything else, and drops parts of the wrong kind', async () => {
    for (const text of ['', '{', '[]', 'null', '{"format":"x"}']) await expect(open(text)).rejects.toThrow('isn’t a note');
    await expect(open('{"format":"sevawell-note","version":2,"note":{}}')).rejects.toThrow('newer');
    const odd = await open('{"format":"sevawell-note","version":1,"note":{"name":5,"date":"no","transcript":{},"key_points":[1,"a"],"reports":[null,{"content":[]}],"seconds":-4}}');
    expect(odd).toMatchObject({ transcript: '', key_points: ['a'], session_info: { name: 'Visit', duration_seconds: 0 } });
    expect(odd.reports).toHaveLength(1);
  });
});

describe('documents', () => {
  const sessions = (id) => [{ messages: [{ attachments: [{ id }] }, {}] }];

  it('are saved with their chat, cut to fit, and deleted after it', async () => {
    const saved = new Map();
    const docs = {
      read: async (id) => saved.get(id) ?? null,
      change: async (id, edit) => { const body = {}; edit(body); saved.set(id, body); },
      remove: async (id) => { saved.delete(id); },
    };
    globalThis.fetch = async () => new Response(JSON.stringify({ text: 'x'.repeat(100), name: 'a.txt', kind: 'text', chars: 100, truncated: false }));
    const files = documents(docs);
    const { attachments: [one], errors } = await files.addAll([new File(['x'], 'a.txt'), new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'b.pdf')]);
    expect(errors).toMatchObject([{ name: 'b.pdf' }]);
    expect(saved.size).toBe(0);
    await files.keep(sessions(one.id));
    expect(saved.size).toBe(1);
    expect(await files.forQuestion([one], 10)).toEqual([{ title: 'a.txt', text: 'xxxxxxxxxx', cut: true }]);
    const body = { sessions: [{ id: 'chat', messages: sessions(one.id)[0].messages }] };
    expect(settleFiles(body)).toEqual([]);
    body.sessions = [{ id: 'chat', messages: [] }]; // a window that hasn't seen the document
    expect(settleFiles(body)).toEqual([]);
    body.sessions = [];
    expect(settleFiles(body)).toEqual([one.id]);
    await files.drop([one.id]);
    await expect(files.forQuestion([one], 10)).rejects.toThrow('isn’t here any more');
  });
});
