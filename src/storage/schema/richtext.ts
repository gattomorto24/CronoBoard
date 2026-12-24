import { HEX_PATTERN, isColorToken } from '@/design-system/tokens';
import { emptyDoc } from '@/features/text/doc';
import type { RichMark, RichNode } from '@/types/model';

const BLOCKS = new Set([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'hardBreak',
]);
const MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link', 'highlight', 'textStyle']);
const MAX_DEPTH = 12;

/** Only links that cannot run code. Everything else is dropped. */
export function safeHref(href: unknown): string | null {
  if (typeof href !== 'string') return null;
  const trimmed = href.trim();
  return /^(https?:\/\/|mailto:|tel:)/i.test(trimmed) ? trimmed.slice(0, 2048) : null;
}

const isColor = (v: unknown): v is string => typeof v === 'string' && (isColorToken(v) || HEX_PATTERN.test(v));

/** Editors store resolved CSS (`var(--c-red)`); documents keep the token. */
export const colorFromCss = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const token = /^var\(--c-([\w-]+)\)$/.exec(value)?.[1];
  if (token && isColorToken(token)) return token;
  return isColor(value) ? value : null;
};

function sanitizeMark(raw: unknown): RichMark | null {
  const m = raw as RichMark | null;
  if (!m || !MARKS.has(m.type)) return null;
  const attrs = m.attrs ?? {};
  switch (m.type) {
    case 'link': {
      const href = safeHref(attrs['href']);
      return href ? { type: 'link', attrs: { href } } : null;
    }
    case 'highlight':
      return { type: 'highlight', attrs: { color: colorFromCss(attrs['color']) ?? 'yellow' } };
    case 'textStyle': {
      const color = colorFromCss(attrs['color']);
      const size = Number.parseFloat(String(attrs['fontSize'] ?? ''));
      const out: Record<string, unknown> = {};
      if (color) out['color'] = color;
      if (size >= 6 && size <= 400) out['fontSize'] = `${size}px`;
      return Object.keys(out).length ? { type: 'textStyle', attrs: out } : null;
    }
    default:
      return { type: m.type };
  }
}

function sanitizeNode(raw: unknown, depth: number): RichNode | null {
  const n = raw as RichNode | null;
  if (!n || typeof n !== 'object' || depth > MAX_DEPTH) return null;
  if (n.type === 'text') {
    if (typeof n.text !== 'string' || !n.text) return null;
    const marks = (Array.isArray(n.marks) ? n.marks : []).map(sanitizeMark).filter((m) => m !== null);
    return { type: 'text', text: n.text, ...(marks.length ? { marks } : {}) };
  }
  if (!BLOCKS.has(n.type)) return null;
  const node: RichNode = { type: n.type };
  const attrs = n.attrs ?? {};
  const out: Record<string, unknown> = {};
  if (n.type === 'heading') out['level'] = [1, 2, 3].includes(attrs['level'] as number) ? attrs['level'] : 2;
  if (n.type === 'taskItem') out['checked'] = attrs['checked'] === true;
  if (n.type === 'orderedList' && Number.isInteger(attrs['start'])) out['start'] = attrs['start'];
  if (['left', 'center', 'right', 'justify'].includes(attrs['textAlign'] as string)) out['textAlign'] = attrs['textAlign'];
  if (Object.keys(out).length) node.attrs = out;
  if (Array.isArray(n.content)) {
    const content = n.content.map((c) => sanitizeNode(c, depth + 1)).filter((c) => c !== null);
    if (content.length) node.content = content;
  }
  return node;
}

/** Rebuilds a document from a whitelist, so imported text can never carry markup or scripts. */
export function sanitizeDoc(raw: unknown): RichNode {
  const doc = raw as RichNode | null;
  if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) return emptyDoc();
  const content = doc.content.map((c) => sanitizeNode(c, 1)).filter((c) => c !== null && c.type !== 'text') as RichNode[];
  return content.length ? { type: 'doc', content } : emptyDoc();
}
