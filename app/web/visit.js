/**
 * The made-up visit that New note plays in the demo. No microphone is opened: the lines below
 * arrive on a timer, the way the desktop app sends them while two people talk.
 */
import { ago, session } from './sessions.js';

const TURNS = [
  ['You', 'Hello Nora. What can I help with today?'],
  ['Nora', 'My throat has been sore since Monday, and it hurts to swallow.'],
  ['You', 'I am sorry to hear that. Any fever or cough with it?'],
  ['Nora', 'I was 38.2 last night. No cough at all.'],
  ['You', 'Thank you. Any allergies to medicines?'],
  ['Nora', 'No, none.'],
  ['You', 'Let me have a look. Your tonsils are red and swollen, and the glands in your neck are tender.'],
  ['Nora', 'Do I need antibiotics?'],
  ['You', 'I would like to take a throat swab first. We should have the result tomorrow, and I will call you then.'],
  ['Nora', 'What can I do until then?'],
  ['You', 'Rest, drink plenty, and take paracetamol as the packet says. If you cannot swallow fluids or you find it hard to breathe, get urgent help.'],
  ['Nora', 'Okay. I will wait for your call.'],
];

const FILE = 'nora-sore-throat';
const finished = (seconds) => session({
  id: FILE, name: 'Nora K., sore throat', when: ago(0), minutes: Math.max(1, Math.round(seconds / 60)), folder: 'f-primary',
  people: ['Clinician', 'Nora'],
  summary: 'Sore throat since Monday with a temperature of 38.2 last night. A throat swab was planned, and Nora will get a call with the result tomorrow.',
  points: ['Sore throat since Monday, painful to swallow.', 'Temperature 38.2 last night. No cough.', 'No medicine allergies.'],
  actions: ['Take a throat swab.', 'Call Nora with the result tomorrow.'],
  turns: TURNS,
  reports: [
    ['soap-note', 'Visit Note (SOAP)', `## Subjective

- Sore throat since Monday, painful to swallow.
- Temperature of **38.2** last night. No cough.
- No medicine allergies.

## Objective

- Tonsils red and swollen.
- Glands in the neck are tender.

## Assessment

- Not documented.

## Plan

- Throat swab. Result expected tomorrow.
- Clinician will call with the result.
- Rest, fluids, and paracetamol as the packet says.
- Urgent help if unable to swallow fluids or finding it hard to breathe.`],
    ['patient-instructions', 'Patient Instructions', `## What We Talked About

Your throat has been sore since Monday. We are testing a swab to find out more before choosing a treatment.

## What to Do at Home

1. Rest and drink plenty.
2. Take paracetamol as the packet says.

## When to Get Help

Get urgent help if you cannot swallow fluids or you find it hard to breathe.

## Next Step

We will call you with the swab result tomorrow.`],
  ],
});

/** Milliseconds between words, and between one person finishing and the next one starting. */
const WORD = 170;
const PAUSE = 700;

/** The bridge handlers for one visit at a time. `send` reaches the interface; `save` stores the note. */
export function visit({ send, save, started }) {
  let run = null;
  let count = 0;
  const seconds = () => (run ? Math.floor(((run.pausedAt ?? Date.now()) - run.startedAt) / 1000) : 0);

  function play(current) {
    let turn = 0;
    let shown = 0;
    let start = 0;
    const tick = () => {
      if (run !== current || turn >= TURNS.length) return;
      if (current.pausedAt) return void setTimeout(tick, 250);
      const [who, text] = TURNS[turn];
      const words = text.split(' ');
      if (shown === 0) start = seconds();
      shown += 1;
      const isFinal = shown >= words.length;
      const segment = { text: words.slice(0, shown).join(' '), start, end: seconds(), isFinal, speaker: who === 'You' ? 'You' : 'Others' };
      if (isFinal) {
        current.segments.push(segment);
        turn += 1;
        shown = 0;
      }
      send('live-transcript-chunk', { sessionName: current.name, segment });
      setTimeout(tick, isFinal ? PAUSE : WORD);
    };
    setTimeout(tick, PAUSE);
  }

  return {
    'start-recording-ui': async (_e, name, _trigger, appendTo) => {
      if (appendTo) return { success: false, error: 'This demo can’t add to a finished note. Press New note to watch a made-up visit.' };
      if (run) return { success: false, error: 'A made-up visit is already playing.' };
      count += 1;
      run = { id: `visit-${count}`, name: String(name ?? '').trim() || 'Note', startedAt: Date.now(), pausedAt: null, segments: [] };
      play(run);
      started();
      return { success: true, sessionName: run.name, recordingId: run.id };
    },
    'pause-recording-ui': async () => {
      if (run && !run.pausedAt) run.pausedAt = Date.now();
      return { success: true };
    },
    'resume-recording-ui': async () => {
      if (run?.pausedAt) {
        run.startedAt += Date.now() - run.pausedAt;
        run.pausedAt = null;
      }
      return { success: true };
    },
    'stop-recording-ui': async () => {
      if (!run) return { success: true };
      const note = finished(seconds());
      const { name } = run;
      run = null;
      save(note);
      send('processing-complete', { success: true, sessionName: name, meetingData: structuredClone(note) });
      return { success: true, summaryFile: note.session_info.summary_file };
    },
    'get-queue-status': async () => ({
      success: true, isProcessing: false, queueSize: 0, currentJob: null, currentReprocesses: [],
      hasRecording: Boolean(run), isPaused: Boolean(run?.pausedAt), elapsedSeconds: seconds(),
      sessionName: run?.name ?? null, recordingSummaryFile: null, recordingId: run?.id ?? null, chatSummaryFile: null,
    }),
    'get-live-transcript-state': async () => ({
      success: true, sessionName: run?.name ?? null, segments: run ? [...run.segments] : [], priorSegments: [], ready: true, error: null,
    }),
  };
}
