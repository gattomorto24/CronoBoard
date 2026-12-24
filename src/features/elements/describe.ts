import { docToText } from '@/features/text/doc';
import { t } from '@/lib/i18n';
import type { BoardElement, ElementType } from '@/types/model';

const NAMES: Record<ElementType, string> = {
  sticky: 'Sticky note',
  text: 'Text',
  shape: 'Shape',
  connector: 'Connector',
  drawing: 'Drawing',
  image: 'Image',
  file: 'File',
  checklist: 'Checklist',
  table: 'Table',
  code: 'Code block',
};

export const elementName = (type: ElementType) => t(NAMES[type]);

/** Everything a person could search for inside an element. */
export function elementText(el: BoardElement): string {
  switch (el.type) {
    case 'sticky':
      return [el.title, docToText(el.content)].filter(Boolean).join('\n').trim();
    case 'text':
    case 'shape':
      return docToText(el.content).trim();
    case 'connector':
      return el.label;
    case 'image':
      return el.alt;
    case 'file':
      return el.name;
    case 'checklist':
      return [el.title, ...el.items.map((i) => i.text)].filter(Boolean).join('\n');
    case 'table':
      return el.rows.map((r) => r.map((c) => c.text).join('\t')).join('\n').trim();
    case 'code':
      return [el.title, el.code].filter(Boolean).join('\n');
    case 'drawing':
      return '';
  }
}

/** Spoken description for screen readers. */
export function describeElement(el: BoardElement): string {
  const text = elementText(el).replace(/\s+/g, ' ').slice(0, 160);
  return text ? `${elementName(el.type)}: ${text}` : elementName(el.type);
}
