/** One whole note as a file, to open in another Sevawell account. */
const FORMAT = 'sevawell-note';
const MOST = 2_500_000;
const text = (value, most = 1_000_000) => (typeof value === 'string' ? value.slice(0, most) : '');
const lines = (value) => (Array.isArray(value) ? value.filter((x) => typeof x === 'string').slice(0, 500) : []);
const list = (value) => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : []);
const date = (value) => (Number.isNaN(Date.parse(value)) ? new Date().toISOString() : new Date(value).toISOString());

/** Only what the note says. Folders stay behind, because the other account has its own. */
function parts(note) {
  const info = note.session_info ?? {};
  return {
    name: text(info.name, 200), date: date(info.processed_at), seconds: Number(info.duration_seconds) || 0,
    transcript: text(note.transcript), diarised_text: text(note.diarised_text), is_diarised: note.is_diarised === true,
    summary: text(note.summary), key_points: lines(note.key_points), action_items: lines(note.action_items),
    participants: lines(note.participants), user_notes: text(note.user_notes),
    discussion_areas: list(note.discussion_areas).slice(0, 200).map((a) => ({ title: text(a.title, 500), analysis: text(a.analysis) })),
    reports: list(note.reports).slice(0, 100).map((r) => ({
      template_id: text(r.template_id, 100), template_name: text(r.template_name, 200), content: text(r.content), created_at: date(r.created_at),
    })),
  };
}

export function toFile(note) {
  const name = (note.session_info.name || 'Visit').replace(/[\\/:*?"<>|\p{Cc}\s]+/gu, ' ').trim().slice(0, 80) || 'Visit';
  return { filename: `${name}.sevawell`, text: JSON.stringify({ format: FORMAT, version: 1, note: parts(note) }, null, 2) };
}

/** A file can come from anybody, so every part is checked and the note gets a new id. */
export async function fromFile(file, { id, summaryFile }) {
  const wrong = new Error('This isn’t a note from Sevawell. Choose a file that ends in .sevawell.');
  if (file.size > MOST) throw new Error('This note is too large to open.');
  let found;
  try {
    found = JSON.parse(await file.text());
  } catch {
    throw wrong;
  }
  if (found?.format !== FORMAT || !found.note || typeof found.note !== 'object') throw wrong;
  if (found.version !== 1) throw new Error('This note was saved by a newer Sevawell. Reload the page, then try again.');
  const raw = found.note;
  const { name, date: processed, seconds, ...rest } = parts({ ...raw, session_info: { name: raw.name, processed_at: raw.date, duration_seconds: raw.seconds } });
  const reports = rest.reports.map((report, i) => ({ id: `r-${id}-${i}`, model: '', ...report }));
  return {
    ...rest, reports, folders: [], ...(reports.length && { active_report: reports.at(-1).id }),
    session_info: {
      name: name || 'Visit', summary_file: summaryFile, processed_at: processed, updated_at: new Date().toISOString(), duration_seconds: Math.max(0, seconds),
      transcription_failed: false, notes_generated: Boolean(rest.summary || reports.length), processing: false, folders: [],
    },
  };
}
