import type { ReactNode } from 'react';

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).map((part, i) => {
    if (part.startsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

type Block = { kind: 'h2' | 'h3' | 'p' | 'li'; text: string; depth: number; mark: string };

export function parse(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of markdown.split('\n')) {
    const text = raw.trim();
    if (!text || /^-{3,}$/.test(text)) continue;
    const heading = /^(#{1,6})\s+(.*)/.exec(text);
    const item = /^([-*•]|\d+[.)])\s+(.*)/.exec(text);
    const depth = Math.min(3, Math.floor((raw.length - raw.trimStart().length) / 2));
    if (heading) blocks.push({ kind: heading[1].length < 3 ? 'h2' : 'h3', text: heading[2], depth: 0, mark: '' });
    else if (item) blocks.push({ kind: 'li', text: item[2], depth, mark: /\d/.test(item[1]) ? item[1] : '•' });
    else blocks.push({ kind: 'p', text, depth: 0, mark: '' });
  }
  return blocks;
}

const LOOK = {
  h2: 'mt-6 mb-2 text-[1.22rem] font-semibold tracking-[-.01em] first:mt-1', h3: 'mt-3.5 mb-1 text-base',
  p: 'mb-2', li: 'mb-2 grid grid-cols-[1.4em_minmax(0,1fr)]',
};

export function NoteView({ markdown }: { markdown: string }) {
  return parse(markdown).map(({ kind: Tag, text, depth, mark }, i) =>
    Tag === 'li'
      ? <p key={i} className={LOOK.li} style={{ marginLeft: depth * 20 }}><span className="text-muted-foreground">{mark}</span><span>{inline(text)}</span></p>
      : <Tag key={i} className={/^not documented\.?$/i.test(text) ? `${LOOK.p} font-semibold text-destructive` : LOOK[Tag]}>{inline(text)}</Tag>);
}

/** While a note is being written, hides the asterisks of a phrase that has not finished arriving. */
export const settled = (text: string) =>
  text.replace(/[^\n]*$/, (line) => (line.split('**').length % 2 ? line : line.replace(/\*\*(?!.*\*\*)/, '')));

/** Plain text for pasting: most records systems show markdown marks as they are. */
export function plain(markdown: string): string {
  const out: string[] = [];
  for (const { kind, text, depth, mark } of parse(markdown)) {
    const clean = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\s][^*]*)\*/g, '$1');
    if (kind === 'h2' || kind === 'h3') out.push(out.length ? `\n${clean}` : clean);
    else if (kind === 'li') out.push(`${'  '.repeat(depth)}${mark === '•' ? '-' : mark} ${clean}`);
    else out.push(clean);
  }
  return out.join('\n');
}
