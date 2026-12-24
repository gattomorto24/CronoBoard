import { readableInk } from '@/design-system/color';
import { CODE_COLORS, CONTENT_COLORS, resolveColor, type ResolvedTheme } from '@/design-system/tokens';
import { dashArray, headPath, routeConnector, type ElementLookup } from '@/features/connectors/route';
import { strokePath } from '@/features/drawing/stroke';
import { isPdf } from '@/features/elements/defaults';
import { labelPadding, labelInsets, shapePath } from '@/features/elements/shapePath';
import { CODE_HEADER, PDF_HEADER, STICKY_PADDING } from '@/features/elements/metrics';
import { formatBytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { LANGUAGES, tokenize } from '@/services/highlight';
import type {
  BoardElement,
  ChecklistElement,
  CodeElement,
  ConnectorElement,
  DrawingElement,
  FileElement,
  ImageElement,
  ShapeElement,
  StickyElement,
  TableElement,
  TextElement,
  TextStyle,
} from '@/types/model';
import { ellipsize, textWidth } from './fonts';
import { group, type FontSpec, type Prim, type Shadow } from './prims';
import { checkbox, layoutParagraph, layoutRich, type Block, type TextRun } from './richLayout';

/** Each function mirrors the matching component in features/elements/views. */

const CARD_SHADOW: Shadow[] = [
  { y: 8, blur: 24, spread: -12, color: '#171728', alpha: 0.14 },
  { y: 1, blur: 2, spread: 0, color: '#171728', alpha: 0.04 },
];

const sans = (size: number, weight = 400): FontSpec => ({ family: 'sans', size, weight, italic: false });
const rich = (el: { content: TextElement['content']; text: TextStyle }, width: number, ink: string, theme: ResolvedTheme) =>
  layoutRich(el.content, width, { ...el.text, family: el.text.font, color: el.text.color ? resolveColor(el.text.color, theme) : ink, theme });

const plain = (text: string, width: number, font: FontSpec, line: number, color: string, extra: Partial<TextRun> = {}, align: 'left' | 'center' | 'right' = 'left'): Block =>
  layoutParagraph([{ text, font, color, alpha: 1, ...extra }], width, { font, lineHeight: line / font.size, align });

const singleLine = (text: string, x: number, middle: number, max: number, font: FontSpec, fill: string): Prim => {
  const cut = ellipsize(text, max, font);
  return { k: 'text', x, y: middle + font.size * 0.355, text: cut, font, fill, w: textWidth(cut, font) };
};

const at = (block: Block, x: number, y: number): Prim => group(block.prims, { move: [x, y] });

function sticky(el: StickyElement, theme: ResolvedTheme): { prims: Prim[]; h: number } {
  const fill = resolveColor(el.color, theme);
  const ink = readableInk(fill);
  const width = el.w - STICKY_PADDING * 2;
  const content: Prim[] = [];
  let y = STICKY_PADDING;
  if (el.title !== null) {
    const title = plain(
      el.title || t('Title'),
      width,
      { family: el.text.font, size: el.text.size, weight: 650, italic: false },
      el.text.size * 1.35,
      el.text.color ? resolveColor(el.text.color, theme) : ink,
      { alpha: el.title ? 1 : 0.42 },
      el.text.align === 'justify' ? 'left' : el.text.align,
    );
    content.push(at(title, STICKY_PADDING, y));
    y += title.h + 8;
  }
  const body = rich(el, width, ink, theme);
  content.push(at(body, STICKY_PADDING, y));
  const h = el.autoHeight ? Math.max(el.h, y + body.h + STICKY_PADDING) : el.h;
  return {
    h: y + body.h + STICKY_PADDING,
    prims: [
      {
        k: 'rect',
        x: 0,
        y: 0,
        w: el.w,
        h,
        r: 12,
        fill,
        ...(el.shadow
          ? {
              shadows: [
                { y: 8, blur: 20, spread: -8, color: '#171728', alpha: 0.16 },
                { y: 1, blur: 2, spread: 0, color: '#171728', alpha: 0.05 },
              ],
            }
          : {}),
      },
      { k: 'rect', x: 0.5, y: 0.5, w: el.w - 1, h: h - 1, r: 11.5, stroke: '#171728', sw: 1, alpha: 0.055 },
      group(content, { clip: { x: 0, y: 0, w: el.w, h, r: 12 } }),
    ],
  };
}

function shape(el: ShapeElement, theme: ResolvedTheme): Prim[] {
  const fill = el.fill ? resolveColor(el.fill, theme) : undefined;
  const ink = fill ? readableInk(fill) : CONTENT_COLORS[theme].ink;
  const [l, tp, r, b] = labelInsets(el.shape);
  const [px, py] = labelPadding(el);
  const x = l * el.w + px;
  const y = tp * el.h + py;
  const w = el.w * (1 - l - r) - px * 2;
  const h = el.h * (1 - tp - b) - py * 2;
  const label = rich(el, w, ink, theme);
  const shift = el.verticalAlign === 'top' ? 0 : el.verticalAlign === 'middle' ? (h - label.h) / 2 : h - label.h;
  return [
    {
      k: 'path',
      d: shapePath(el),
      ...(fill ? { fill } : {}),
      ...(el.stroke ? { stroke: resolveColor(el.stroke, theme), sw: el.strokeWidth, dash: dashArray(el.strokeStyle, el.strokeWidth), cap: el.strokeStyle === 'dotted' ? 'round' : 'butt' } : {}),
      ...(el.shadow
        ? {
            shadows: [
              { y: 6, blur: 20, spread: 0, color: '#171728', alpha: 0.12 },
              { y: 1, blur: 2, spread: 0, color: '#171728', alpha: 0.06 },
            ],
          }
        : {}),
    },
    group([at(label, x, y + Math.max(0, shift))], { clip: { x: l * el.w, y: tp * el.h, w: el.w * (1 - l - r), h: el.h * (1 - tp - b), r: 0 } }),
  ];
}

function connector(el: ConnectorElement, lookup: ElementLookup, theme: ResolvedTheme): Prim[] {
  const route = routeConnector(el, lookup);
  const color = resolveColor(el.stroke, theme);
  const prims: Prim[] = [
    { k: 'path', d: route.d, stroke: color, sw: el.strokeWidth, dash: dashArray(el.strokeStyle, el.strokeWidth), cap: 'round' },
  ];
  for (const [head, tip, dir] of [
    [el.startHead, route.start, route.startDir],
    [el.endHead, route.end, route.endDir],
  ] as const) {
    if (head === 'none') continue;
    const d = headPath(head, tip, dir, el.strokeWidth);
    prims.push({ k: 'path', d, stroke: color, cap: 'round', ...(head === 'arrow' ? { sw: el.strokeWidth } : { fill: color, sw: 1 }) });
  }
  if (el.label) {
    const font = sans(13, 500);
    const text = plain(el.label, 204, font, 20, CONTENT_COLORS[theme].ink, {}, 'center');
    const natural = plain(el.label, 204, font, 20, CONTENT_COLORS[theme].ink);
    const w = natural.w + 16;
    const h = text.h + 4;
    const x = route.mid.x - w / 2;
    const y = route.mid.y - h / 2;
    prims.push({ k: 'rect', x, y, w, h, r: 6, fill: CONTENT_COLORS[theme].canvas });
    prims.push(at(text, route.mid.x - 102, y + 2));
  }
  return prims;
}

function drawing(el: DrawingElement, theme: ResolvedTheme): Prim[] {
  return [
    group(
      el.strokes.map((s): Prim => ({ k: 'path', d: strokePath(s), fill: resolveColor(s.color, theme), alpha: s.opacity })),
      { scale: [el.w / el.naturalW, el.h / el.naturalH] },
    ),
  ];
}

function image(el: ImageElement, theme: ResolvedTheme): Prim[] {
  const { crop } = el;
  return [
    {
      k: 'rect',
      x: 0,
      y: 0,
      w: el.w,
      h: el.h,
      r: el.radius,
      ...(el.shadow
        ? {
            // The caster stays hidden behind the picture.
            fill: CONTENT_COLORS[theme]['surface-2'],
            shadows: [{ y: 12, blur: 28, spread: -10, color: '#171728', alpha: 0.28 }],
          }
        : {}),
    },
    group([{ k: 'image', source: `asset:${el.assetId}`, x: (-crop.x / crop.w) * el.w, y: (-crop.y / crop.h) * el.h, w: el.w / crop.w, h: el.h / crop.h }], {
      clip: { x: 0, y: 0, w: el.w, h: el.h, r: el.radius },
    }),
  ];
}

const card = (w: number, h: number, theme: ResolvedTheme, inner: Prim[]): Prim[] => {
  const c = CONTENT_COLORS[theme];
  return [
    { k: 'rect', x: 0, y: 0, w, h, r: 14, fill: c.surface, shadows: CARD_SHADOW },
    group(inner, { clip: { x: 0, y: 0, w, h, r: 14 } }),
    { k: 'rect', x: 0.5, y: 0.5, w: w - 1, h: h - 1, r: 13.5, stroke: c.line, sw: 1 },
  ];
};

const PAGE_ICON = 'M9 1.5H4A1.5 1.5 0 0 0 2.5 3v10A1.5 1.5 0 0 0 4 14.5h8a1.5 1.5 0 0 0 1.5-1.5V6ZM9 1.5V6h4.5M5.5 9h5M5.5 11.5h5';

function file(el: FileElement, theme: ResolvedTheme): Prim[] {
  const c = CONTENT_COLORS[theme];
  if (isPdf(el)) {
    const h = el.h - PDF_HEADER;
    const size = formatBytes(el.size);
    const small = sans(11);
    return card(el.w, el.h, theme, [
      { k: 'rect', x: 0, y: PDF_HEADER, w: el.w, h, fill: '#FFFFFF' },
      { k: 'image', source: `pdf:${el.id}`, x: 0, y: PDF_HEADER, w: el.w, h },
      { k: 'rect', x: 0, y: PDF_HEADER - 1, w: el.w, h: 1, fill: c.line },
      group([{ k: 'path', d: PAGE_ICON, stroke: c.red, sw: 1.3, cap: 'round' }], { move: [13, PDF_HEADER / 2 - 8] }),
      singleLine(el.name, 37, PDF_HEADER / 2, el.w - 37 - textWidth(size, small) - 28, sans(13, 500), c.ink),
      singleLine(size, el.w - 14 - textWidth(size, small), PDF_HEADER / 2, 120, small, c['ink-2']),
    ]);
  }
  const mid = el.h / 2;
  return card(el.w, el.h, theme, [
    { k: 'rect', x: 13, y: mid - 20, w: 40, h: 40, r: 8, fill: c['surface-2'] },
    group([{ k: 'path', d: PAGE_ICON, stroke: c['ink-2'], sw: 1.1, cap: 'round' }], { move: [23, mid - 10], scale: [1.25, 1.25] }),
    singleLine(el.name, 65, mid - 9, el.w - 65 - 16, sans(13, 500), c.ink),
    singleLine(formatBytes(el.size), 65, mid + 10, el.w - 65 - 16, sans(12), c['ink-2']),
  ]);
}

function checklist(el: ChecklistElement, theme: ResolvedTheme): { prims: Prim[]; h: number } {
  const c = CONTENT_COLORS[theme];
  const pad = 15;
  const width = el.w - pad * 2;
  const done = el.items.filter((i) => i.done).length;
  const accent = resolveColor(el.color, theme);
  const counter = `${done}/${el.items.length}`;
  const counterFont = sans(12);
  const counterWidth = textWidth(counter, counterFont);
  const title = plain(el.title || t('Checklist'), width - counterWidth - 12, sans(15, 600), 22, el.title ? c.ink : c['ink-3']);
  const prims: Prim[] = [at(title, pad, pad), singleLine(counter, el.w - pad - counterWidth, pad + 11, 200, counterFont, c['ink-2'])];
  let y = pad + title.h + 8;
  prims.push({ k: 'rect', x: pad, y, w: width, h: 4, r: 2, fill: c['surface-2'] });
  if (done) prims.push({ k: 'rect', x: pad, y, w: Math.max(4, (width * done) / el.items.length), h: 4, r: 2, fill: accent });
  y += 12;
  for (const item of el.items) {
    if (el.hideDone && item.done) continue;
    const text = plain(item.text || t('New task'), width - 28, sans(14), 20, item.done || !item.text ? c['ink-3'] : c.ink, item.done ? { strike: true } : {});
    prims.push(...checkbox(pad, y + 6, 18, 6, item.done, accent, theme === 'dark' ? '#4A4A52' : '#CFCFD7', 1), at(text, pad + 28, y + 5));
    y += text.h + 10;
  }
  if (el.hideDone && done) y += 26;
  const h = y + 11;
  return { prims: card(el.w, h, theme, prims), h };
}

function table(el: TableElement, theme: ResolvedTheme): { prims: Prim[]; h: number } {
  const c = CONTENT_COLORS[theme];
  const inner = el.w - 2;
  const total = el.columns.reduce((a, b) => a + b, 0) || 1;
  const widths = el.columns.map((w) => (w / total) * inner);
  const prims: Prim[] = [];
  let y = 1;
  el.rows.forEach((row, r) => {
    const lastRow = r === el.rows.length - 1;
    const blocks = row.map((cell, i) => {
      const header = (el.headerRow && r === 0) || (el.headerColumn && i === 0);
      const last = i === row.length - 1;
      const fill = cell.fill ? resolveColor(cell.fill, theme) : header ? c['surface-2'] : null;
      const ink = cell.fill ? readableInk(fill!) : c.ink;
      return { fill, block: plain(cell.text || ' ', widths[i]! - 24 - (last ? 0 : 1), sans(13, header ? 600 : 400), 20, ink, {}, cell.align) };
    });
    const h = Math.max(38, ...blocks.map((b) => b.block.h + 18 + (lastRow ? 0 : 1)));
    let x = 1;
    blocks.forEach(({ fill, block }, i) => {
      const w = widths[i]!;
      if (fill) prims.push({ k: 'rect', x, y, w, h, fill });
      prims.push(at(block, x + 12, y + 9));
      if (i < row.length - 1) prims.push({ k: 'rect', x: x + w - 1, y, w: 1, h, fill: c.line });
      x += w;
    });
    y += h;
    if (!lastRow) prims.push({ k: 'rect', x: 1, y: y - 1, w: inner, h: 1, fill: c.line });
  });
  return { prims: card(el.w, y + 1, theme, prims), h: y + 1 };
}

function code(el: CodeElement, theme: ResolvedTheme): { prims: Prim[]; h: number } {
  const c = CONTENT_COLORS[theme];
  const font: FontSpec = { family: 'mono', size: 13, weight: 400, italic: false };
  const lines = tokenize(el.code, el.language);
  const language = LANGUAGES.find((l) => l.value === el.language)?.label ?? el.language;
  const small = sans(11);
  const languageWidth = textWidth(language, small);
  const prims: Prim[] = [
    singleLine(el.title || language, 15, 1 + CODE_HEADER / 2, el.w - languageWidth - 48, sans(12, 500), c.ink),
    { k: 'rect', x: 0, y: CODE_HEADER, w: el.w, h: 1, fill: c.line },
  ];
  if (el.title) prims.push(singleLine(language, el.w - 15 - languageWidth, 1 + CODE_HEADER / 2, 200, small, c['ink-2']));
  const gutter = el.lineNumbers ? 14 + textWidth('0'.repeat(String(lines.length).length), font) : 0;
  const width = el.w - 2 - gutter - 28;
  let y = 1 + CODE_HEADER + 12;
  lines.forEach((tokens, i) => {
    const runs = tokens.map((tk): TextRun => ({ text: tk.text.replaceAll('\t', '  '), font: tk.color === 'comment' ? { ...font, italic: true } : font, color: tk.color ? CODE_COLORS[theme][tk.color] : c.ink, alpha: 1 }));
    const block = layoutParagraph(runs.length ? runs : [{ text: ' ', font, color: c.ink, alpha: 1 }], width, { font, lineHeight: 20 / 13, align: 'left' });
    if (el.lineNumbers) {
      const number = String(i + 1);
      const w = textWidth(number, font);
      prims.push({ k: 'text', x: 1 + gutter - w, y: y + block.baseline, text: number, font, fill: c['ink-3'], w });
    }
    prims.push(at(block, 1 + gutter + 14, y));
    y += block.h;
  });
  const h = y + 15;
  return { prims: card(el.w, h, theme, prims), h };
}

export function elementPrims(el: BoardElement, lookup: ElementLookup, theme: ResolvedTheme): Prim {
  if (el.type === 'connector') return group(connector(el, lookup, theme), { alpha: el.opacity });
  const prims = (() => {
    switch (el.type) {
      case 'sticky':
        return sticky(el, theme).prims;
      case 'text':
        return rich(el, el.w, CONTENT_COLORS[theme].ink, theme).prims;
      case 'shape':
        return shape(el, theme);
      case 'drawing':
        return drawing(el, theme);
      case 'image':
        return image(el, theme);
      case 'file':
        return file(el, theme);
      case 'checklist':
        return checklist(el, theme).prims;
      case 'table':
        return table(el, theme).prims;
      case 'code':
        return code(el, theme).prims;
    }
  })();
  return group(prims, {
    move: [el.x, el.y],
    alpha: el.opacity,
    ...(el.rotation ? { rotate: [el.rotation, el.w / 2, el.h / 2] } : {}),
  });
}

/** Height the content needs. Lets templates be laid out correctly before they are ever opened. */
export function naturalHeight(el: BoardElement): number {
  switch (el.type) {
    case 'sticky':
      return el.autoHeight ? Math.max(el.h, sticky(el, 'light').h) : el.h;
    case 'text':
      return rich(el, el.w, '#000000', 'light').h;
    case 'checklist':
      return checklist(el, 'light').h;
    case 'table':
      return table(el, 'light').h;
    case 'code':
      return code(el, 'light').h;
    default:
      return el.h;
  }
}
