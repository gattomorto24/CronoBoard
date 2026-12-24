import { FONT_STACKS } from '@/design-system/tokens';
import type { BoardElement, FontFamily, RichNode } from '@/types/model';
import type { FontSpec } from './prims';

export const cssFont = (f: FontSpec) => `${f.italic ? 'italic ' : ''}${f.weight} ${f.size}px ${FONT_STACKS[f.family]}`;

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
let context: Context2D | null = null;
let currentFont = '';

function measurer(font: string): Context2D {
  context ??= document.createElement('canvas').getContext('2d')!;
  if (font !== currentFont) {
    context.font = font;
    currentFont = font;
  }
  return context;
}

const widths = new Map<string, number>();
const metrics = new Map<string, { ascent: number; descent: number }>();

/** Measurements depend on the loaded fonts, so they are dropped whenever new ones arrive. */
export function resetMeasurements(): void {
  widths.clear();
  metrics.clear();
  currentFont = '';
}

export function textWidth(text: string, font: FontSpec): number {
  const css = cssFont(font);
  const key = `${css}\n${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    w = measurer(css).measureText(text).width;
    if (widths.size > 20_000) widths.clear();
    widths.set(key, w);
  }
  return w;
}

export function fontMetrics(font: FontSpec): { ascent: number; descent: number } {
  const css = cssFont(font);
  let m = metrics.get(css);
  if (!m) {
    const box = measurer(css).measureText('x');
    m = { ascent: box.fontBoundingBoxAscent, descent: box.fontBoundingBoxDescent };
    metrics.set(css, m);
  }
  return m;
}

/** Cuts text to a width, ending with an ellipsis. */
export function ellipsize(text: string, max: number, font: FontSpec): string {
  if (textWidth(text, font) <= max) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (textWidth(`${text.slice(0, mid).trimEnd()}…`, font) <= max) low = mid;
    else high = mid - 1;
  }
  return `${text.slice(0, low).trimEnd()}…`;
}

/** Characters and styles used per family: decides which font files have to be loaded. */
export interface FontUsage {
  family: FontFamily;
  italic: boolean;
  chars: Set<string>;
}

export function collectFonts(elements: BoardElement[]): FontUsage[] {
  const usage = new Map<string, FontUsage>();
  const add = (family: FontFamily, italic: boolean, text: string) => {
    const key = `${family}:${italic}`;
    let entry = usage.get(key);
    if (!entry) usage.set(key, (entry = { family, italic, chars: new Set() }));
    for (const c of text) entry.chars.add(c);
  };
  const walk = (node: RichNode, family: FontFamily) => {
    if (node.type === 'text') {
      const marks = node.marks ?? [];
      add(marks.some((m) => m.type === 'code') ? 'mono' : family, marks.some((m) => m.type === 'italic'), node.text ?? '');
    }
    const next = node.type === 'codeBlock' ? 'mono' : family;
    if (node.type === 'orderedList') add(family, false, '0123456789.');
    node.content?.forEach((c) => walk(c, next));
  };
  // Interface labels inside cards: counters, file sizes, dates.
  add('sans', false, '0123456789/.,…–KMGB abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ');
  for (const el of elements) {
    if (el.type === 'sticky' || el.type === 'text' || el.type === 'shape') walk(el.content, el.text.font);
    if (el.type === 'sticky' && el.title) add(el.text.font, false, el.title);
    if (el.type === 'connector') add('sans', false, el.label);
    if (el.type === 'file') add('sans', false, el.name);
    if (el.type === 'checklist') add('sans', false, el.title + el.items.map((i) => i.text).join(''));
    if (el.type === 'table') add('sans', false, el.rows.flat().map((c) => c.text).join(''));
    if (el.type === 'code') {
      add('sans', false, el.title);
      add('mono', false, `${el.code}0123456789`);
    }
  }
  return [...usage.values()];
}

/** Canvas only draws with fonts that have already been downloaded. */
export async function loadFonts(usage: FontUsage[]): Promise<void> {
  await Promise.all(
    usage.map(async ({ family, italic, chars }) => {
      const spec = cssFont({ family, italic, weight: 400, size: 16 });
      const text = [...chars].join('');
      if (!document.fonts.check(spec, text)) {
        await document.fonts.load(spec, text).catch(() => undefined);
        resetMeasurements();
      }
    }),
  );
}

const inRange = (code: number, ranges: string) =>
  ranges.split(',').some((part) => {
    const m = /^\s*U\+([0-9A-F?]+)(?:-([0-9A-F]+))?\s*$/i.exec(part);
    if (!m) return false;
    const from = Number.parseInt(m[1]!.replaceAll('?', '0'), 16);
    const to = Number.parseInt(m[2] ?? m[1]!.replaceAll('?', 'F'), 16);
    return code >= from && code <= to;
  });

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('read-failed'));
    reader.readAsDataURL(blob);
  });
export { toDataUrl };

/** `@font-face` rules with the needed files inlined, so an SVG looks right on any machine. */
export async function embeddedFontCss(usage: FontUsage[]): Promise<string> {
  const rules: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of list) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = rule.style.getPropertyValue('font-family').replace(/["']/g, '');
      const italic = rule.style.getPropertyValue('font-style') === 'italic';
      const range = rule.style.getPropertyValue('unicode-range');
      const wanted = usage.find((u) => u.italic === italic && FONT_STACKS[u.family].startsWith(`'${family}'`));
      if (!wanted || ![...wanted.chars].some((c) => !range || inRange(c.codePointAt(0)!, range))) continue;
      const file = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue('src'))?.[1];
      if (!file) continue;
      const url = new URL(file, sheet.href ?? document.baseURI);
      rules.push(
        fetch(url)
          .then((r) => r.blob())
          .then(toDataUrl)
          .then(
            (data) =>
              `@font-face{font-family:'${family}';font-style:${italic ? 'italic' : 'normal'};font-weight:${rule.style.getPropertyValue('font-weight')};src:url(${data}) format('woff2');${range ? `unicode-range:${range};` : ''}}`,
          ),
      );
    }
  }
  return (await Promise.all(rules)).join('');
}
