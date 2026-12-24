import type { RichMark, RichNode } from '@/types/model';

/** Helpers for the TipTap/ProseMirror JSON documents stored inside elements. */

export const emptyDoc = (): RichNode => ({ type: 'doc', content: [{ type: 'paragraph' }] });

export const plainDoc = (text: string): RichNode => ({
  type: 'doc',
  content: text.split(/\r?\n/).map((line) => ({
    type: 'paragraph',
    ...(line ? { content: [{ type: 'text', text: line }] } : {}),
  })),
});

const BLOCK_BREAK = new Set(['paragraph', 'heading', 'codeBlock', 'listItem', 'taskItem', 'blockquote']);

export function docToText(node: RichNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const inner = (node.content ?? []).map(docToText).join('');
  return BLOCK_BREAK.has(node.type) && !inner.endsWith('\n') ? `${inner}\n` : inner;
}

export const isDocEmpty = (node: RichNode): boolean => {
  if (node.type === 'text') return !(node.text ?? '').trim();
  if (node.type === 'horizontalRule') return false;
  return (node.content ?? []).every(isDocEmpty);
};

/* ───────────── Compact markup used by templates and the welcome board ───────────── */

const INLINE = /(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`|==[^=]+==|~~[^~]+~~|\[[^\]]+\]\([^)]+\))/g;

function inline(source: string): RichNode[] {
  return source
    .split(INLINE)
    .filter(Boolean)
    .map((part): RichNode => {
      const mark = (type: string, cut: number, attrs?: RichMark['attrs']): RichNode => ({
        type: 'text',
        text: part.slice(cut, -cut),
        marks: [attrs ? { type, attrs } : { type }],
      });
      if (/^\*\*.+\*\*$/.test(part)) return mark('bold', 2);
      if (/^_.+_$/.test(part)) return mark('italic', 1);
      if (/^`.+`$/.test(part)) return mark('code', 1);
      if (/^==.+==$/.test(part)) return mark('highlight', 2, { color: 'yellow' });
      if (/^~~.+~~$/.test(part)) return mark('strike', 2);
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      if (link) return { type: 'text', text: link[1]!, marks: [{ type: 'link', attrs: { href: link[2]! } }] };
      return { type: 'text', text: part };
    });
}

const paragraph = (text: string): RichNode =>
  text ? { type: 'paragraph', content: inline(text) } : { type: 'paragraph' };

/**
 * `# Title`, `- item`, `1. item`, `[ ] task`, `[x] task`, `> quote` and inline
 * `**bold**`, `_italic_`, `==highlight==`, `~~strike~~`, `` `code` ``, `[text](url)`.
 */
export function markup(source: string): RichNode {
  const content: RichNode[] = [];
  const append = (listType: string, item: RichNode) => {
    const last = content.at(-1);
    if (last?.type === listType) last.content!.push(item);
    else content.push({ type: listType, content: [item] });
  };
  for (const line of source.split('\n')) {
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,3}) (.*)$/.exec(line)))
      content.push({ type: 'heading', attrs: { level: m[1]!.length }, content: inline(m[2]!) });
    else if ((m = /^\[([ x])\] (.*)$/.exec(line)))
      append('taskList', { type: 'taskItem', attrs: { checked: m[1] === 'x' }, content: [paragraph(m[2]!)] });
    else if ((m = /^- (.*)$/.exec(line))) append('bulletList', { type: 'listItem', content: [paragraph(m[1]!)] });
    else if ((m = /^\d+\. (.*)$/.exec(line))) append('orderedList', { type: 'listItem', content: [paragraph(m[1]!)] });
    else if ((m = /^> (.*)$/.exec(line))) append('blockquote', paragraph(m[1]!));
    else content.push(paragraph(line));
  }
  return { type: 'doc', content };
}
