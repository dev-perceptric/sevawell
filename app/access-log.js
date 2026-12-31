'use strict';

/**
 * Access record: who opened, changed, shared or deleted a note, and when.
 *
 * One JSON object per line in <userData>/access-log/YYYY-MM.jsonl. A note is
 * named by a keyed hash of its file name, because file names can hold a
 * patient's name; nothing from a note is written. Files are never rotated away:
 * a clinic may have to keep them for years. Nothing is sent anywhere.
 */

const crypto = require('node:crypto');
const nodeFs = require('node:fs');
const nodePath = require('node:path');

// The interface reads an open note again after every change; that is one opening.
const REOPEN_MS = 5 * 60 * 1000;

function createAccessLog({ dir, key, user, fs = nodeFs, path = nodePath, now = () => new Date() }) {
  let lastOpened = { note: null, at: 0 };

  function noteId(file) {
    if (typeof file !== 'string' || !file) return null;
    const stem = file.split(/[\\/]/).pop().replace(/_summary\.(md|json)$/, '');
    return crypto.createHmac('sha256', key()).update(stem).digest('hex').slice(0, 16);
  }

  function append(action, { file = null, note = noteId(file) } = {}) {
    const at = now();
    if (action === 'opened') {
      const again = note === lastOpened.note && at - lastOpened.at < REOPEN_MS;
      lastOpened = { note, at: again ? lastOpened.at : +at };
      if (again) return;
    }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const line = { time: at.toISOString(), user, action, ...(note ? { note } : {}) };
    fs.appendFileSync(path.join(dir, `${line.time.slice(0, 7)}.jsonl`), `${JSON.stringify(line)}\n`, { mode: 0o600 });
  }

  /** Newest first. */
  function recent(limit = 100) {
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f)).sort().reverse();
    } catch (_) { /* nothing recorded yet */ }
    const out = [];
    for (const f of files) {
      for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').reverse()) {
        if (out.length >= limit) return out;
        try { if (line) out.push(JSON.parse(line)); } catch (_) { /* a line cut short by a crash */ }
      }
    }
    return out;
  }

  return { append, recent, noteId };
}

module.exports = { createAccessLog };
