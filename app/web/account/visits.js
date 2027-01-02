/**
 * What happens to a visit: record it, write down what was said, write the notes, save them.
 * `notes` is this person's saved notes, `run.live` the words that appear while people talk.
 */
import { ApiError, job, sendSound } from './api.js';
import { live } from './live.js';
import { CallProblem, microphoneProblem, record } from './recorder.js';

const STALE = 2 * 60 * 1000;
const newId = () => `n-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
export const fileOf = (id) => `${id}_summary.md`;
export const idOf = (file) => String(file ?? '').replace(/_summary\.md$/, '');

const clock = (seconds) => {
  const s = Math.floor(seconds);
  const pad = (n) => String(n).padStart(2, '0');
  return s >= 3600 ? `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
};
const spoken = (turns) => turns.map(({ speaker, text, start }) => `[${clock(start ?? 0)}] [Speaker ${speaker}] ${text}`).join('\n\n');
const previewed = (segments) => segments.map((s) => `[${clock(s.start)}] [${s.speaker}] ${s.text}`).join('\n\n');
export const words = (note) => note.diarised_text || note.transcript || '';

/** What the AI reads. A note without a recording still has what the clinician typed. */
export const material = (note) => ({
  transcript: words(note) || '(Nothing was recorded.)',
  own_notes: (note.user_notes ?? '').slice(0, 20_000),
});

/** For a browser, or a test, that keeps no copies. */
const NO_COPY = { add() {}, async about() {}, whole: false, release() {}, async drop() {} };
const NO_COPIES = { open: () => NO_COPY, lost: async () => [], sound: async () => ({ sound: new Blob([]), seconds: 0 }) };
const TRIES = 3; // of a recovered recording by itself. Each one costs money, and a damaged recording never works.

/**
 * Puts the written words where the live ones were. `before` is the whole transcript as it was when this recording stopped.
 * If somebody added to the note since then, nothing of theirs is lost: only this recording's own live words make way.
 */
function placed(now, { before = '', heard = '', append }, said) {
  const divider = append?.divider ?? `--- Resumed ${new Date().toTimeString().slice(0, 5)} ---`;
  if (now === before) return append?.words ? `${append.words}\n\n${divider}\n\n${said}` : said;
  if (heard && now.includes(heard)) return now.replace(heard, () => said);
  return now ? `${now}\n\n${divider}\n\n${said}` : said;
}

export function visits({ notes, formats, broadcast, notify, can, copies = NO_COPIES }) {
  let run = null; // the recording that is going on
  let stopping = 0; // recordings that ended and have no job yet
  const jobs = new Map(); // id → { name, id }, notes being written now
  const kept = new Map(); // id → sound whose words are not saved yet, and the words once we have them
  const picked = new Map(); // made-up path → a file the person chose

  /** Other windows see that this one is still working on a note. */
  function working(id, name, work) {
    jobs.set(id, { id, name });
    const locked = navigator.locks ? navigator.locks.request(`sevawell-${id}`, work) : work();
    return locked.finally(() => jobs.delete(id));
  }
  async function interrupted(id, since) {
    if (jobs.has(id) || Date.now() - Date.parse(since ?? 0) < STALE) return false;
    const held = (await navigator.locks?.query())?.held ?? [];
    return !held.some((lock) => lock.name === `sevawell-${id}`);
  }
  /** A window that was closed too early leaves a note that would say "finishing up" for good. */
  async function honest(note) {
    const info = note.session_info;
    const id = idOf(info.summary_file);
    const givenUp = kept.has(id) && !jobs.has(id);
    if (!info.processing || (!givenUp && !(await interrupted(id, info.updated_at)))) return note;
    info.processing = false;
    info.notes_generated = false;
    if (!info.is_live_transcript && !note.summary) {
      info.transcription_failed = true;
      info.error = 'Sevawell was closed before this recording was written down.';
    }
    return note;
  }

  async function overview(id, { title = false } = {}) {
    const note = await notes.read(id);
    const { overview: short } = await job('/api/overview', { json: material(note) });
    return notes.change(id, (body) => {
      Object.assign(body, { summary: short.summary, key_points: short.key_points, action_items: short.action_items, edited_fields: [] });
      if (title && short.title.trim()) body.session_info.name = short.title.trim();
    });
  }

  async function report(id, templateId, onText = () => {}) {
    const note = await notes.read(id);
    const format = (await formats.all()).find((f) => f.id === templateId);
    if (!format) throw new Error('That template isn’t here any more.');
    const { content } = await job('/api/note', { json: { ...formats.request(format), ...material(note) } }, onText);
    const made = {
      id: `r-${crypto.randomUUID()}`, template_id: format.id, template_name: format.name, model: '',
      content: `${content.trimEnd()}\n\n---\n\n${formats.notice()}`, created_at: new Date().toISOString(),
    };
    await notes.change(id, (body) => {
      body.reports = [...(body.reports ?? []), made];
      body.active_report = made.id;
    });
    return made;
  }

  /** The overview and the person's usual note, at the same time. One can fail without the other. */
  async function writeNotes(id, { title = false, replace = false } = {}) {
    const usual = await formats.usual();
    const before = replace ? (await notes.read(id)).reports ?? [] : [];
    const [short, full] = await Promise.allSettled([overview(id, { title }), report(id, usual)]);
    const failed = [short, full].find((r) => r.status === 'rejected');
    const done = short.status === 'fulfilled' || full.status === 'fulfilled';
    await notes.change(id, (body) => {
      const info = body.session_info;
      info.processing = false;
      info.updated_at = new Date().toISOString();
      info.notes_generated = done || Boolean(body.summary || body.reports?.length);
      if (done) info.notes_stale = false;
      // A rewritten note takes the place of the old one in the same format.
      if (full.status === 'fulfilled') {
        const old = new Set(before.filter((r) => r.template_id === usual && !r.signed).map((r) => r.id));
        body.reports = body.reports.filter((r) => !old.has(r.id));
      }
    });
    if (failed) throw failed.reason;
  }

  async function finish(id, { name, sound, title, append, recordingId, notesText, copy = NO_COPY, before, heard }) {
    let failure = null;
    let hadNotes = append?.hadNotes;
    try {
      if (sound) {
        const waiting = kept.get(id);
        const held = waiting && waiting.recordingId === recordingId ? waiting : { sound, title, append, copy, recordingId, before, heard };
        kept.set(id, held);
        held.turns ??= (await job(`/api/transcribe?upload=${await sendSound(sound)}`, {})).turns;
        const { turns } = held;
        await notes.change(id, (body) => {
          const said = spoken(turns);
          const now = words(body);
          if (now !== (held.before ?? '') && (body.summary || body.reports?.length)) hadNotes = true;
          body.diarised_text = placed(now, held, said);
          body.transcript = body.diarised_text;
          body.is_diarised = true;
          body.session_info.transcription_failed = false;
          body.session_info.is_live_transcript = false;
          delete body.session_info.error;
          if (held.recordingId) body.session_info.recording_written = held.recordingId;
          if (hadNotes) Object.assign(body.session_info, { processing: false, notes_stale: true });
        });
        kept.delete(id);
        void held.copy.drop();
      }
      // Notes typed in the last moment before Stop.
      const typed = notesText?.();
      if (typed !== undefined && typed.trim()) {
        await notes.change(id, (body) => { body.user_notes = append?.typed ? `${append.typed}\n\n${typed}` : typed; });
      }
      if (!hadNotes) {
        if (can().notes) await writeNotes(id, { title });
        else await notes.change(id, (body) => { Object.assign(body.session_info, { processing: false, notes_generated: false }); });
      }
    } catch (error) {
      failure = error;
      await notes.change(id, (body) => {
        const info = body.session_info;
        info.processing = false;
        if (!body.summary && !body.reports?.length) info.notes_generated = false;
        if (sound && kept.has(id) && !append?.words) {
          info.transcription_failed = true;
          info.error = error.message;
        }
      }).catch(() => {});
      notify(kept.has(id)
        ? `${error.message} ${kept.get(id).copy.whole ? 'The recording is kept on this device. To try again, choose' : 'The recording is still in this window, so keep it open and choose'} Re-transcribe recording from the note’s menu.`
        : error.message);
    }
    const note = await notes.read(id).catch(() => null);
    broadcast('processing-complete', {
      success: Boolean(note), sessionName: name, message: failure?.message ?? '', summaryFile: fileOf(id), recordingId: recordingId ?? null,
      ...(note && { meetingData: note, notesGenerated: note.session_info.notes_generated !== false }),
      ...(note?.session_info.transcription_failed && { transcriptionFailed: true, transcriptionError: failure?.message }),
    });
  }

  function newNote(id, name, seconds, extra = {}) {
    const now = new Date().toISOString();
    return {
      session_info: {
        name, summary_file: fileOf(id), processed_at: now, updated_at: now, duration_seconds: Math.round(seconds),
        transcription_failed: false, notes_generated: false, processing: true, folders: [],
      },
      folders: [], transcript: '', diarised_text: '', is_diarised: false, participants: [], summary: '',
      key_points: [], action_items: [], discussion_areas: [], user_notes: '', reports: [], ...extra,
    };
  }

  async function start(name, appendTo, call = false) {
    if (run) throw new Error('A recording is already going on.');
    const before = appendTo && idOf(appendTo);
    if (kept.has(before) || jobs.has(before)) {
      throw new Error('The last recording in this note isn’t written down yet. Let it finish, or choose Re-transcribe recording from the note’s menu first.');
    }
    if (!can().speech) throw new Error('Recording isn’t connected yet. Add the AssemblyAI key on your server to turn it on.');
    const recordingId = `rec-${crypto.randomUUID()}`;
    const current = { id: recordingId, name, appendTo: appendTo ?? null, segments: [], prior: [], notes: undefined, sound: null, preview: null, ready: false, problem: null };
    run = current;
    try {
      if (appendTo && !(await notes.read(idOf(appendTo)))) throw new Error('That note isn’t here any more.');
      try {
        current.sound = await record({
          call,
          onCallLost: () => notify('The call’s sound has stopped. Your microphone is still recording.'),
          onSound: (part) => current.preview?.sound(part),
          onPart: (part) => {
            if (!current.copied) void current.copy?.about({ type: part.type });
            current.copied = true;
            current.copy?.add(part);
          },
          onLost: () => notify('The microphone was disconnected. Press Stop to keep what was recorded.'),
        });
      } catch (error) {
        throw error instanceof CallProblem ? error : new Error(microphoneProblem(error));
      }
    } catch (error) {
      if (run === current) run = null;
      throw error;
    }
    if (run !== current) {
      // Stop was pressed while the browser was still asking about the microphone.
      await current.sound.stop();
      const cancelled = new Error('The recording was stopped before it started.');
      cancelled.cancelled = true;
      throw cancelled;
    }
    current.copy = copies.open(recordingId, { name, begun: new Date().toISOString(), type: '', typed: current.notes ?? '' });
    current.preview = live({
      seconds: current.sound.seconds,
      onReady: () => { current.ready = true; broadcast('live-transcript-ready', { sessionName: name }); },
      onSegment: (segment) => {
        if (segment.isFinal) current.segments.push(segment);
        broadcast('live-transcript-chunk', { sessionName: name, segment });
      },
      onProblem: () => {
        current.problem = { stage: 'Live words', message: 'They aren’t available right now. Your recording is still running.' };
        broadcast('live-transcript-error', { sessionName: name, ...current.problem });
      },
    });
    return { sessionName: name, recordingId };
  }

  async function stop() {
    stopping += 1;
    try {
      return await end();
    } finally {
      stopping -= 1;
    }
  }
  async function end() {
    const current = run;
    run = null;
    if (!current?.sound) return {};
    const seconds = current.sound.seconds();
    const sound = await current.sound.stop();
    current.preview?.stop();
    const copy = current.copy ?? NO_COPY;
    if (!sound.size) {
      void copy.drop();
      notify('Nothing was recorded. Check that your microphone is on, then try again.');
      return {};
    }
    const heard = previewed(current.segments);
    let id = null;
    let append = null;
    let before = ''; // the transcript as it is saved below
    const typed = current.notes ?? '';
    const endedAt = new Date();
    async function save() {
      if (current.appendTo) {
        id = idOf(current.appendTo);
        const divider = `--- Resumed ${endedAt.toTimeString().slice(0, 5)} ---`;
        const saved = await notes.change(id, (body) => {
          append = { words: words(body), divider, typed: body.user_notes ?? '', hadNotes: Boolean(body.summary || body.reports?.length) };
          const info = body.session_info;
          body.diarised_text = append.words && heard ? `${append.words}\n\n${divider}\n\n${heard}` : append.words || heard;
          body.transcript = body.diarised_text;
          before = body.diarised_text;
          body.is_diarised = true;
          if (typed.trim()) body.user_notes = append.typed ? `${append.typed}\n\n${typed}` : typed;
          info.duration_seconds = Math.round((info.duration_seconds ?? 0) + seconds);
          info.updated_at = new Date().toISOString();
          info.processing = true;
        });
        current.name = saved.session_info.name;
        return;
      }
      id ??= newId();
      before = heard;
      const note = newNote(id, current.name, seconds, { transcript: heard, diarised_text: heard, is_diarised: Boolean(heard), user_notes: typed });
      note.session_info.is_live_transcript = Boolean(heard);
      await notes.change(id, (body) => { Object.assign(body, note); }, {});
    }
    /** The sound is only in this window, so it is never given up on because a first save failed. */
    async function saveInTheEnd() {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        try {
          return await save();
        } catch (error) {
          if (error.status === 404) {
            current.appendTo = null;
            id = null;
          }
        }
      }
    }
    let saved = true;
    try {
      await save();
    } catch (error) {
      saved = false;
      if (error.status === 404) {
        current.appendTo = null;
        id = null;
      }
      notify(`${error.message} Your recording is safe in this window, so keep it open. Sevawell will keep trying to save it.`);
    }
    void copy.about({ note: saved ? id : undefined, append, before, heard, typed, title: current.name === 'Note', seconds });
    let last = typed;
    current.late = (text) => { last = text; };
    recent.set(current.name, current);
    void working(id ?? current.id, current.name, async () => {
      if (!saved) {
        await saveInTheEnd();
        void copy.about({ note: id, append, before });
      }
      await finish(id, {
        name: current.name, sound, copy, append, before, heard, title: current.name === 'Note', recordingId: current.id,
        notesText: () => (last === typed ? undefined : last),
      });
    }).finally(() => { if (recent.get(current.name) === current) recent.delete(current.name); });
    return saved ? { summaryFile: fileOf(id) } : {};
  }
  const recent = new Map(); // name → a stopped recording whose typed notes may still arrive

  /** A new title for a note, from what is in it. */
  async function retitle(id) {
    const { title } = await job('/api/title', { json: material(await notes.read(id)) });
    if (!title.title.trim()) throw new Error('No title came back. Please try again.');
    await notes.change(id, (body) => { body.session_info.name = title.title.trim(); });
  }

  async function bring(file, name) {
    const id = newId();
    const title = name.trim() || 'Imported recording';
    const note = newNote(id, title, await measure(file));
    await notes.change(id, (body) => { Object.assign(body, note); }, {});
    void working(id, title, () => finish(id, { name: title, sound: file, title: false }));
  }

  /** Recordings that a closed or crashed window left on this device. Each becomes a note, or finishes the one it has. */
  async function recover() {
    for (const { id: recordingId, about } of await copies.lost()) {
      // Somebody is adding to that note. Its turn comes later.
      if (taken(about.note)) continue;
      const copy = copies.open(recordingId, about, { again: true });
      try {
        await recoverOne(recordingId, about, copy);
      } catch {
        // Without a connection, for example. Let go of it, so that the next look finds it again.
        if (kept.get(about.note)?.recordingId === recordingId) kept.delete(about.note);
        copy.release();
      }
    }
  }
  const taken = (id) => Boolean(id) && (jobs.has(id) || kept.has(id) || (run?.appendTo && idOf(run.appendTo) === id));

  async function recoverOne(recordingId, about, copy) {
    const { sound, seconds } = await copies.sound(recordingId, about.type);
    const note = about.note ? await notes.read(about.note) : null;
    // Empty, or its note was deleted, or its words were saved in the last moment.
    if (!sound.size || (about.note && !note) || note?.session_info.recording_written === recordingId) return copy.drop();
    const title = about.title ?? about.name === 'Note';
    if (!note) {
      const id = newId();
      const made = newNote(id, about.name === 'Note' ? 'Recovered recording' : about.name, seconds, { user_notes: about.typed ?? '' });
      if (about.begun) made.session_info.processed_at = about.begun;
      await notes.change(id, (body) => { Object.assign(body, made); }, {});
      about.note = id;
    }
    const id = about.note;
    if (taken(id)) return copy.release();
    const { append = null, before, heard } = about;
    const tries = (about.tries ?? 0) + 1;
    kept.set(id, { sound, title, append, copy, recordingId, before, heard });
    await copy.about({ note: id, title, tries });
    const again = tries <= TRIES && can().speech;
    const { session_info: { name } } = await notes.change(id, (body) => {
      Object.assign(body.session_info, { processing: again, updated_at: new Date().toISOString() },
        !again && { transcription_failed: true, error: 'This recording isn’t written down yet.' });
    });
    notify(again ? `Sevawell found a recording that wasn’t finished, “${name}”, and is writing it down now.`
      : `“${name}” has a recording that isn’t written down yet. Choose Re-transcribe recording from its menu.`);
    if (again) await working(id, name, () => finish(id, { name, sound, title, append, recordingId, copy }));
  }

  /** The length of a recording, if this browser can open it. */
  function measure(file) {
    return new Promise((resolve) => {
      const audio = new Audio();
      const url = URL.createObjectURL(file);
      const done = (seconds) => { URL.revokeObjectURL(url); resolve(Number.isFinite(seconds) ? seconds : 0); };
      audio.onloadedmetadata = () => done(audio.duration);
      audio.onerror = () => done(0);
      setTimeout(() => done(0), 5000);
      audio.src = url;
    });
  }

  return {
    get busy() { return Boolean(run) || stopping > 0 || jobs.size > 0; },
    get recording() { return Boolean(run); },
    get unsaved() { return Boolean(run) || stopping > 0 || jobs.size > 0 || kept.size > 0; },
    level: () => run?.sound?.level() ?? 0,
    start, stop, honest, report, retitle, newId,
    working: (id) => jobs.has(id) || kept.has(id),
    pause: () => run?.sound?.pause(),
    resume: () => run?.sound?.resume(),
    typed(name, text) {
      if (run?.name === name) {
        run.notes = text;
        void run.copy?.about({ typed: text });
      }
      else recent.get(name)?.late(text);
    },
    /** The words so far, for a question about the visit that is going on. */
    soFar: () => run && { title: run.name, text: [run.notes, previewed(run.segments)].filter(Boolean).join('\n\n') },
    queue() {
      const [current] = jobs.values();
      return {
        success: true, isProcessing: jobs.size > 0, queueSize: jobs.size, currentJob: current?.name ?? null,
        currentReprocesses: [...jobs.values()].map((j) => ({ summaryFile: fileOf(j.id), sessionName: j.name })),
        hasRecording: Boolean(run), isPaused: Boolean(run?.sound?.paused), elapsedSeconds: Math.floor(run?.sound?.seconds() ?? 0),
        sessionName: run?.name ?? null, recordingSummaryFile: run?.appendTo ?? null, recordingId: run?.id ?? null,
        chatSummaryFile: run?.appendTo ?? null, liveSummaryFile: current ? fileOf(current.id) : null,
      };
    },
    preview: () => ({
      success: true, sessionName: run?.name ?? null, segments: run?.segments ?? [], priorSegments: run?.prior ?? [],
      ready: run?.ready ?? false, error: run?.problem ?? null,
    }),
    hold(file) {
      const path = `/chosen/${crypto.randomUUID().slice(0, 8)}/${file.name}`;
      picked.set(path, file);
      return path;
    },
    take(path) {
      const file = picked.get(path);
      picked.delete(path);
      return file;
    },
    async bring(path, name) {
      const file = this.take(path);
      if (!file) throw new Error('Choose the file again, please.');
      if (!can().speech) throw new Error('Importing isn’t connected yet. Add the AssemblyAI key on your server to turn it on.');
      if (file.size > 200 * 1024 * 1024) throw new Error('This recording is too large. The limit is 200 MB.');
      await bring(file, String(name ?? ''));
    },
    hasSound: (id) => kept.has(id),
    /** A deleted note takes its recording along. */
    forget(id) {
      void kept.get(id)?.copy.drop();
      kept.delete(id);
    },
    recover,
    async again(id) {
      const { sound, title, append, copy, recordingId } = kept.get(id);
      const note = await notes.change(id, (body) => {
        Object.assign(body.session_info, { processing: true, updated_at: new Date().toISOString() });
      });
      const name = note.session_info.name;
      await working(id, name, () => finish(id, { name, sound, title, append, copy, recordingId }));
      if (kept.has(id)) throw new Error('The recording could not be written down.');
    },
    async rewrite(id, name) {
      await working(id, name, () => writeNotes(id, { replace: true, title: name === 'Note' }));
    },
    failure: (error) => (error instanceof ApiError || error instanceof Error ? error.message : 'Something went wrong. Please try again.'),
  };
}
