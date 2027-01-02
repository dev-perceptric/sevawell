/** Giving the voices in a transcript a name. The machine calls them Speaker A, Speaker B and so on. */
const LINE = /^([ \t]*\[\d{1,3}:\d{2}(?::\d{2})?\][ \t]*)\[([^\]\n]+)\]/gm;
const MADE = /^Speaker [A-Z0-9]{1,2}$/;
const LIVE = ['You', 'Others'];

export const speakersIn = (text) => [...new Set([...(text ?? '').matchAll(LINE)].map((m) => m[2]))].filter((name) => !LIVE.includes(name));

const clean = (name) => String(name ?? '').replace(/[[\]\s]+/g, ' ').trim().slice(0, 60);

/** Changes the note it is given. `names` is { "Speaker A": "Clinician" }. */
export function nameSpeakers(note, names) {
  // Perhaps in another window, which would put the old names back.
  if (note.session_info?.processing) throw new Error('This note is still being written. Try again once it’s done.');
  const wanted = new Map(Object.entries(names).map(([from, to]) => [from, clean(to)]).filter(([from, to]) => to && to !== from));
  if (!wanted.size) return;
  const marked = (text) => text?.replace(LINE, (all, before, name) => (wanted.has(name) ? `${before}[${wanted.get(name)}]` : all));
  // Only a name the machine made is safe to look for in the note: "Patient" can also be an ordinary word there.
  const made = [...wanted.keys()].filter((name) => MADE.test(name));
  const mention = made.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${made.join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  const written = (value) => {
    if (typeof value === 'string') return mention ? value.replace(mention, (name) => wanted.get(name)) : value;
    if (Array.isArray(value)) return value.map(written);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, written(inner)]));
    return value;
  };
  note.diarised_text = marked(note.diarised_text);
  note.transcript = marked(note.transcript);
  for (const key of ['summary', 'key_points', 'action_items', 'discussion_areas']) if (note[key]) note[key] = written(note[key]);
  // A signed report stays as it was signed.
  note.reports = (note.reports ?? []).map((report) => (report.signed ? report : { ...report, content: written(report.content) }));
}
