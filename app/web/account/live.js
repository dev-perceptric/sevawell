/**
 * The words that appear while people talk. They come from AssemblyAI straight to this page, with a
 * token from our server that works once. They are a preview: the saved transcript is made from the
 * whole recording afterwards.
 */
import { send } from './api.js';

const WAITING = 20 * 60; // 50 ms parts to hold while connecting, so a minute
const TRIES = 5;

export function live({ seconds, onSegment, onReady, onProblem }) {
  let socket = null;
  let ended = false;
  let tries = 0;
  let offset = 0;
  let clinician = null;
  let waiting = [];
  const turns = new Map(); // the speaker each unfinished turn started with

  function heard(turn) {
    const text = turn.transcript?.trim();
    if (!text) return;
    // The first voice is most often the clinician's. The saved transcript says Speaker A and B.
    clinician ??= turn.speaker_label ?? null;
    if (!turns.has(turn.turn_order)) {
      turns.set(turn.turn_order, !turn.speaker_label || turn.speaker_label === clinician ? 'You' : 'Others');
    }
    const words = turn.words ?? [];
    const start = offset + (words[0]?.start ?? 0) / 1000;
    onSegment({
      text, start, end: Math.max(start, offset + (words.at(-1)?.end ?? 0) / 1000),
      isFinal: Boolean(turn.end_of_turn), speaker: turns.get(turn.turn_order),
    });
    if (turn.end_of_turn) turns.delete(turn.turn_order);
  }

  async function open() {
    try {
      const { url } = await send('POST', '/api/live', {}, { ask: false });
      if (ended) return;
      const next = new WebSocket(url);
      next.binaryType = 'arraybuffer';
      next.onopen = () => {
        if (ended) return next.close();
        offset = Math.max(0, seconds() - waiting.length * 0.05);
        turns.clear();
        socket = next;
        waiting.forEach((part) => next.send(part));
        waiting = [];
        onReady();
      };
      next.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type === 'Turn') {
          tries = 0;
          heard(message);
        }
      };
      next.onclose = () => { socket = null; again(); };
    } catch {
      again();
    }
  }
  function again() {
    if (ended) return;
    tries += 1;
    if (tries > TRIES) {
      ended = true;
      waiting = [];
      onProblem();
      return;
    }
    setTimeout(() => { if (!ended) void open(); }, 1000 * tries);
  }

  void open();
  return {
    sound(part) {
      if (ended) return;
      if (socket) socket.send(part);
      else {
        waiting.push(part);
        if (waiting.length > WAITING) waiting.shift();
      }
    },
    stop() {
      ended = true;
      waiting = [];
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'Terminate' }));
      // AssemblyAI closes the connection itself after that. This is for when it does not.
      const old = socket;
      setTimeout(() => old?.close(), 3000);
    },
  };
}
