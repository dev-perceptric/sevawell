/** The note formats: Sevawell's own, the person's changes to them, and the ones they wrote. */
import { get } from './api.js';

export function formats(docs) {
  let builtIn = null;
  let notice = '';
  const load = async () => {
    if (!builtIn) ({ templates: builtIn, notice } = await get('/api/templates'));
    return builtIn;
  };
  const mine = async () => ({ changed: {}, own: [], usual: 'soap-note', ...(await docs.read('templates')) });
  const change = (edit) => docs.change('templates', (body) => {
    body.changed ??= {};
    body.own ??= [];
    edit(body);
  }, {});

  async function all() {
    const [ours, theirs] = await Promise.all([load(), mine()]);
    return [
      ...ours.map((f) => ({ ...f, ...theirs.changed[f.id], id: f.id, builtin: true, locked: false })),
      ...theirs.own.map((f) => ({ ...f, builtin: false, locked: false })),
    ];
  }
  const usual = async () => {
    const [list, { usual: id }] = await Promise.all([all(), mine()]);
    return list.some((f) => f.id === id) ? id : 'soap-note';
  };

  return {
    all,
    usual,
    notice: () => notice,
    /** Our own formats go by name. Changed ones and theirs are sent as text. */
    request: (format) => (builtIn.some((f) => f.id === format.id && f.prompt === format.prompt) ? { template: format.id } : { prompt: format.prompt }),
    async save(format) {
      const name = String(format.name ?? '').trim();
      const prompt = String(format.prompt ?? '').trim();
      if (!name) throw new Error('Give the template a name first.');
      if (!prompt) throw new Error('Write what the template should contain first.');
      if (prompt.length > 8000) throw new Error('This template is too long. The limit is 8,000 characters.');
      const isOurs = (await load()).some((f) => f.id === format.id);
      const id = format.id || `t-${crypto.randomUUID()}`;
      const kept = { name: name.slice(0, 200), icon: format.icon ?? '', prompt, language: format.language ?? 'auto', format: 'markdown' };
      await change((body) => {
        if (isOurs) body.changed[id] = kept;
        else body.own = [...body.own.filter((f) => f.id !== id), { ...kept, id }];
      });
      return (await all()).find((f) => f.id === id);
    },
    remove: (id) => change((body) => { body.own = body.own.filter((f) => f.id !== id); }),
    reset: (id) => change((body) => { delete body.changed[id]; }),
    setUsual: (id) => change((body) => { body.usual = id; }),
  };
}
