import { hexToRgb } from '@/design-system/color';
import { resolveColor, type ResolvedTheme } from '@/design-system/tokens';
import type { FontFamily, RichMark, RichNode, TextAlign } from '@/types/model';
import { fontMetrics, textWidth } from './fonts';
import type { FontSpec, Prim } from './prims';

/**
 * Typesets rich text without the DOM. The numbers mirror styles/richtext.css:
 * change one and the other has to follow.
 */

export interface TextRun {
  text: string;
  font: FontSpec;
  color: string;
  alpha: number;
  underline?: boolean;
  strike?: boolean;
  /** Highlighter colour behind the text. */
  mark?: string;
  /** Inline code: tinted background and side padding. */
  code?: boolean;
}

interface Piece extends TextRun {
  w: number;
  pad: number;
}

interface Word {
  pieces: Piece[];
  /** Trailing whitespace hangs over the edge, as it does in browsers. */
  space: Piece[];
  w: number;
  hardBreak: boolean;
}

interface Line {
  pieces: Piece[];
  w: number;
  above: number;
  below: number;
  last: boolean;
}

const CJK = '\\u3000-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef';
const SPLIT = new RegExp(`(\\n|[^\\S\\n]+|[${CJK}]|[^\\s${CJK}-]*-+(?=[^\\d\\s])|[^\\s${CJK}-]+|-)`, 'g');

function toWords(runs: TextRun[]): Word[] {
  const words: Word[] = [];
  let word: Word = { pieces: [], space: [], w: 0, hardBreak: false };
  const flush = () => {
    words.push(word);
    word = { pieces: [], space: [], w: 0, hardBreak: false };
  };
  for (const run of runs) {
    const parts = run.text.match(SPLIT) ?? [];
    parts.forEach((text, i) => {
      if (text === '\n') {
        word.hardBreak = true;
        return flush();
      }
      // Side padding of inline code belongs to its first and last piece.
      const pad = run.code ? run.font.size * 0.32 : 0;
      const w = textWidth(text, run.font) + (i === 0 ? pad : 0) + (i === parts.length - 1 ? pad : 0);
      const piece: Piece = { ...run, text, w, pad: i === 0 ? pad : 0 };
      if (/^\s/.test(text)) {
        word.space.push(piece);
        return;
      }
      if (word.space.length) flush();
      word.pieces.push(piece);
      word.w += w;
      if (/-$/.test(text) || new RegExp(`^[${CJK}]$`).test(text)) flush();
    });
  }
  if (word.pieces.length || word.space.length) flush();
  return words;
}

/** Splits a word that is wider than the line, keeping surrogate pairs together. */
function breakWord(word: Word, max: number): Word[] {
  const out: Word[] = [];
  let part: Word = { pieces: [], space: [], w: 0, hardBreak: false };
  for (const piece of word.pieces) {
    let text = '';
    const push = () => {
      if (!text) return;
      const w = textWidth(text, piece.font);
      part.pieces.push({ ...piece, text, w });
      part.w += w;
      text = '';
    };
    for (const char of piece.text) {
      if (part.w + textWidth(text + char, piece.font) > max && (text || part.pieces.length)) {
        push();
        out.push(part);
        part = { pieces: [], space: [], w: 0, hardBreak: false };
      }
      text += char;
    }
    push();
  }
  part.space = word.space;
  part.hardBreak = word.hardBreak;
  out.push(part);
  return out;
}

const sameStyle = (a: Piece, b: Piece) =>
  a.font === b.font && a.color === b.color && a.mark === b.mark && a.code === b.code && a.underline === b.underline && a.strike === b.strike && a.alpha === b.alpha;

const lineBox = (font: FontSpec, lineHeight: number) => {
  const { ascent, descent } = fontMetrics(font);
  const half = (font.size * lineHeight - ascent - descent) / 2;
  return { above: ascent + half, below: descent + half };
};

export interface ParagraphStyle {
  font: FontSpec;
  lineHeight: number;
  align: TextAlign;
}

export interface Block {
  prims: Prim[];
  h: number;
  /** Width actually used by the longest line. */
  w: number;
  /** Baseline of the first line. */
  baseline: number;
}

export function layoutParagraph(runs: TextRun[], width: number, style: ParagraphStyle): Block {
  const strut = lineBox(style.font, style.lineHeight);
  const lines: Line[] = [];
  const blank = (): Line => ({ pieces: [], w: 0, ...strut, last: false });
  let line = blank();
  let pendingSpace: Piece[] = [];
  const close = (last: boolean) => {
    line.last = last;
    lines.push(line);
    line = blank();
    pendingSpace = [];
  };
  const place = (word: Word) => {
    const gap = pendingSpace.reduce((n, p) => n + p.w, 0);
    line.pieces.push(...pendingSpace, ...word.pieces);
    line.w += gap + word.w;
    pendingSpace = word.space;
    if (word.hardBreak) close(true);
  };
  for (const word of toWords(runs)) {
    const gap = pendingSpace.reduce((n, p) => n + p.w, 0);
    if (line.pieces.length && line.w + gap + word.w > width + 0.01 && word.pieces.length) close(false);
    if (word.w > width) {
      const parts = breakWord(word, width);
      parts.forEach((part, i) => {
        place(part);
        if (i < parts.length - 1) close(false);
      });
    } else place(word);
  }
  if (line.pieces.length || pendingSpace.length || !lines.length || runs.at(-1)?.text.endsWith('\n')) close(true);
  lines.at(-1)!.last = true;

  const under: Prim[] = [];
  const over: Prim[] = [];
  let y = 0;
  let baseline = 0;
  let widest = 0;
  lines.forEach((ln, index) => {
    for (const p of ln.pieces) {
      const box = lineBox(p.font, style.lineHeight);
      ln.above = Math.max(ln.above, box.above);
      ln.below = Math.max(ln.below, box.below);
    }
    widest = Math.max(widest, ln.w);
    const free = Math.max(0, width - ln.w);
    const spaces = ln.pieces.filter((p) => /^\s/.test(p.text)).length;
    const stretch = style.align === 'justify' && !ln.last && spaces ? free / spaces : 0;
    let x = style.align === 'center' ? free / 2 : style.align === 'right' ? free : 0;
    const base = y + ln.above;
    if (!index) baseline = base;
    for (let i = 0; i < ln.pieces.length; ) {
      const first = ln.pieces[i]!;
      let text = first.text;
      let w = first.w + (/^\s/.test(first.text) ? stretch : 0);
      let j = i + 1;
      // Joined neighbours are drawn together so kerning matches the browser.
      while (j < ln.pieces.length && !stretch && sameStyle(first, ln.pieces[j]!)) {
        text += ln.pieces[j]!.text;
        w += ln.pieces[j]!.w;
        j++;
      }
      const m = fontMetrics(first.font);
      const s = first.font.size;
      if (first.mark) under.push({ k: 'rect', x, y: base - m.ascent - s * 0.05, w, h: m.ascent + m.descent + s * 0.1, r: s * 0.2, fill: first.mark, alpha: 0.38 });
      if (first.code) under.push({ k: 'rect', x, y: base - m.ascent - s * 0.1, w, h: m.ascent + m.descent + s * 0.2, r: s * 0.3, fill: first.color, alpha: 0.09 });
      if (text.trim()) {
        const tx = x + first.pad;
        over.push({ k: 'text', x: tx, y: base, text, font: first.font, fill: first.color, alpha: first.alpha, w: textWidth(text, first.font) });
        if (first.underline) over.push({ k: 'rect', x: tx, y: base + s * 0.14, w, h: Math.max(1, s / 15), fill: first.color, alpha: first.alpha * 0.6 });
        if (first.strike) over.push({ k: 'rect', x: tx, y: base - s * 0.3, w, h: Math.max(1, s / 15), fill: first.color, alpha: first.alpha });
      }
      x += w;
      i = j;
    }
    y += ln.above + ln.below;
  });
  return { prims: [...under, ...over], h: y, w: widest, baseline };
}

/* ───────────── Documents ───────────── */

export interface RichStyle {
  family: FontFamily;
  size: number;
  weight: number;
  lineHeight: number;
  align: TextAlign;
  color: string;
  theme: ResolvedTheme;
}

interface Context extends RichStyle {
  alpha: number;
  strike: boolean;
}

function runsOf(nodes: RichNode[] | undefined, ctx: Context): TextRun[] {
  const cache = new Map<string, FontSpec>();
  const font = (family: FontFamily, size: number, weight: number, italic: boolean) => {
    const key = `${family}${size}|${weight}|${italic}`;
    let spec = cache.get(key);
    if (!spec) cache.set(key, (spec = { family, size, weight, italic }));
    return spec;
  };
  return (nodes ?? []).map((node): TextRun => {
    if (node.type === 'hardBreak') return { text: '\n', font: font(ctx.family, ctx.size, ctx.weight, false), color: ctx.color, alpha: ctx.alpha };
    const has = (type: string): RichMark | undefined => node.marks?.find((m) => m.type === type);
    const style = has('textStyle')?.attrs ?? {};
    const size = Number.parseFloat(String(style['fontSize'] ?? '')) || ctx.size;
    const code = !!has('code');
    const highlight = has('highlight')?.attrs?.['color'];
    const link = !!has('link');
    const color = style['color'] ? resolveColor(String(style['color']), ctx.theme) : link ? (ctx.theme === 'dark' ? '#8DB6FF' : '#1D5FD6') : ctx.color;
    return {
      text: (node.text ?? '').replaceAll('\u200b', ''),
      font: font(code ? 'mono' : ctx.family, code ? size * 0.88 : size, has('bold') ? Math.max(650, ctx.weight) : ctx.weight, !!has('italic')),
      color,
      alpha: ctx.alpha,
      ...(link || has('underline') ? { underline: true } : {}),
      ...(ctx.strike || has('strike') ? { strike: true } : {}),
      ...(highlight ? { mark: resolveColor(String(highlight), ctx.theme) } : {}),
      ...(code ? { code: true } : {}),
    };
  });
}

const offset = (prims: Prim[], x: number, y: number): Prim => ({ k: 'group', children: prims, move: [x, y] });

const HEADINGS = { 1: 1.75, 2: 1.35, 3: 1.12 } as const;
const headingScale = (node: RichNode) => HEADINGS[Number(node.attrs?.['level'] ?? 2) as 1 | 2 | 3] ?? 1.35;

/** Space above a block, in ems of the surrounding text: the rhythm of styles/richtext.css. */
function spaceBetween(previous: RichNode, node: RichNode, gap: number): number {
  if (previous.type === 'paragraph' && node.type === 'paragraph') return 0;
  const scale = node.type === 'heading' ? headingScale(node) : node.type === 'codeBlock' ? 0.86 : 1;
  if (previous.type === 'horizontalRule' || node.type === 'horizontalRule') return 0.7 * scale;
  return (previous.type === 'heading' ? 0.2 : gap) * scale;
}

function stack(nodes: RichNode[] | undefined, width: number, ctx: Context, gap: number): Block {
  const prims: Prim[] = [];
  let y = 0;
  let w = 0;
  let baseline = 0;
  (nodes ?? []).forEach((node, i) => {
    if (i) y += spaceBetween(nodes![i - 1]!, node, gap) * ctx.size;
    const block = layoutNode(node, width, ctx);
    prims.push(offset(block.prims, 0, y));
    if (!i) baseline = block.baseline;
    y += block.h;
    w = Math.max(w, block.w);
  });
  return { prims, h: y, w, baseline };
}

function layoutNode(node: RichNode, width: number, ctx: Context): Block {
  const em = ctx.size;
  const align = (node.attrs?.['textAlign'] as TextAlign | undefined) ?? ctx.align;
  const paragraph = (c: Context) =>
    layoutParagraph(runsOf(node.content, c), width, { font: { family: c.family, size: c.size, weight: c.weight, italic: false }, lineHeight: c.lineHeight, align });
  switch (node.type) {
    case 'paragraph':
      return paragraph(ctx);
    case 'heading': {
      return paragraph({ ...ctx, size: em * headingScale(node), weight: 650, lineHeight: 1.25 });
    }
    case 'bulletList':
    case 'orderedList':
    case 'taskList': {
      const prims: Prim[] = [];
      const indent = em * 1.5;
      const lineHeight = em * ctx.lineHeight;
      let number = Number(node.attrs?.['start'] ?? 1);
      let y = 0;
      let w = 0;
      let baseline = 0;
      (node.content ?? []).forEach((item, i) => {
        if (i) y += em * 0.2;
        const checked = item.attrs?.['checked'] === true;
        const inner = stack(item.content, Math.max(1, width - indent), checked ? { ...ctx, alpha: ctx.alpha * 0.5, strike: true } : ctx, 0.2);
        if (!i) baseline = inner.baseline;
        if (node.type === 'bulletList') {
          prims.push({ k: 'rect', x: em * 0.42, y: y + lineHeight / 2 - em * 0.17, w: em * 0.34, h: em * 0.34, r: em, fill: ctx.color, alpha: 0.55 * ctx.alpha });
        } else if (node.type === 'orderedList') {
          const font: FontSpec = { family: ctx.family, size: em, weight: ctx.weight, italic: false };
          const text = `${number++}.`;
          prims.push({ k: 'text', x: 0, y: y + inner.baseline, text, font, fill: ctx.color, alpha: 0.6 * ctx.alpha, w: textWidth(text, font) });
        } else {
          prims.push(...checkbox(0, y + lineHeight / 2 - em / 2, em, em * 0.28, checked, resolveColor('accent', ctx.theme), ctx.color, 0.45));
        }
        prims.push(offset(inner.prims, indent, y));
        y += inner.h;
        w = Math.max(w, inner.w + indent);
      });
      return { prims, h: y, w, baseline };
    }
    case 'blockquote': {
      const pad = em * 0.85 + 3;
      const inner = stack(node.content, Math.max(1, width - pad), { ...ctx, alpha: ctx.alpha * 0.82 }, 0.35);
      return {
        prims: [{ k: 'rect', x: 0, y: 0, w: 3, h: inner.h, fill: ctx.color, alpha: 0.22 }, offset(inner.prims, pad, 0)],
        h: inner.h,
        w: inner.w + pad,
        baseline: inner.baseline,
      };
    }
    case 'codeBlock': {
      const size = em * 0.86;
      const px = size * 0.75;
      const py = size * 0.6;
      const mono: Context = { ...ctx, family: 'mono', size, weight: 400, lineHeight: 1.55 };
      const inner = layoutParagraph(runsOf(node.content, mono), Math.max(1, width - px * 2), {
        font: { family: 'mono', size, weight: 400, italic: false },
        lineHeight: 1.55,
        align: 'left',
      });
      const h = inner.h + py * 2;
      return {
        prims: [{ k: 'rect', x: 0, y: 0, w: width, h, r: 8, fill: ctx.color, alpha: 0.07 }, offset(inner.prims, px, py)],
        h,
        w: width,
        baseline: inner.baseline + py,
      };
    }
    case 'horizontalRule':
      return { prims: [{ k: 'rect', x: 0, y: 0, w: width, h: 1, fill: ctx.color, alpha: 0.2 }], h: 1, w: width, baseline: 0 };
    default:
      return { prims: [], h: 0, w: 0, baseline: 0 };
  }
}

export function checkbox(x: number, y: number, size: number, r: number, checked: boolean, accent: string, line: string, lineAlpha: number): Prim[] {
  if (!checked) return [{ k: 'rect', x: x + 0.75, y: y + 0.75, w: size - 1.5, h: size - 1.5, r: r - 0.75, stroke: line, sw: 1.5, alpha: lineAlpha }];
  const [cr, cg, cb] = hexToRgb(accent);
  const dark = (cr * 299 + cg * 587 + cb * 114) / 1000 > 170;
  const s = size / 16;
  return [
    { k: 'rect', x, y, w: size, h: size, r, fill: accent },
    {
      k: 'path',
      d: `M${x + 3.8 * s} ${y + 8.4 * s}L${x + 6.6 * s} ${y + 11.2 * s}L${x + 12.2 * s} ${y + 5.2 * s}`,
      stroke: dark ? '#17171A' : '#FFFFFF',
      sw: 2.2 * s,
      cap: 'round',
    },
  ];
}

export function layoutRich(doc: RichNode, width: number, style: RichStyle): Block {
  return stack(doc.content, Math.max(1, width), { ...style, alpha: 1, strike: false }, 0.35);
}
