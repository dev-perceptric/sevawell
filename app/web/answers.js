/** Prepared answers for the demo's chat. They only repeat what the sample notes say. */
const title = (note) => note.session_info.name;

export function answer(question, notes) {
  const q = question.toLowerCase();
  const named = notes.filter((n) => q.includes(title(n).split(/[ ,]/)[0].toLowerCase()));
  const scope = named.length ? named : notes;
  const list = (items) => items.map((x) => `- ${x}`).join('\n');

  if (/follow|to.?do|action|next step|task|plan|outstanding/.test(q)) {
    return `Next steps from ${scope.length === 1 ? 'this session' : 'your sessions'}:\n\n${scope.map((n) => `**${title(n)}**\n${list(n.action_items)}`).join('\n\n')}`;
  }
  if (/allerg/.test(q)) {
    const known = scope.filter((n) => /allerg/i.test(n.key_points.join()));
    return known.length ? known.map((n) => `**${title(n)}:** penicillin allergy.`).join('\n') : 'No allergy was mentioned in these notes.';
  }
  if (scope.length === 1) return `${scope[0].summary}\n\n${list(scope[0].key_points)}`;
  if (/summar|recap|today|week|recent|happen/.test(q)) return scope.map((n) => `**${title(n)}:** ${n.summary}`).join('\n\n');
  return 'This demo has prepared answers only. Try "What are my next steps?", "Summarise this week" or "How is Amara\'s knee?"';
}
