import { createId } from '@/lib/id';
import { emptyDoc } from '@/features/text/doc';
import type {
  BoardElement,
  ElementBase,
  ElementOf,
  ElementType,
  Endpoint,
  Point,
  TableCell,
  TextStyle,
} from '@/types/model';

export const textStyle = (over: Partial<TextStyle> = {}): TextStyle => ({
  font: 'sans',
  size: 16,
  weight: 400,
  align: 'left',
  lineHeight: 1.45,
  color: null,
  ...over,
});

const base = (w: number, h: number): Omit<ElementBase, 'boardId'> => ({
  id: createId(),
  x: 0,
  y: 0,
  w,
  h,
  rotation: 0,
  z: 0,
  opacity: 1,
  locked: false,
  groupId: null,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

export const freeEndpoint = (p: Point): Endpoint => ({ elementId: null, anchor: 'auto', x: p.x, y: p.y });
export const tableCell = (text = ''): TableCell => ({ text, fill: null, align: 'left' });

type Factories = { [T in ElementType]: () => Omit<ElementOf<T>, 'boardId'> };

const factories: Factories = {
  sticky: () => ({
    ...base(208, 208),
    type: 'sticky',
    color: '#FFF1A8',
    title: null,
    content: emptyDoc(),
    text: textStyle({ size: 16 }),
    autoHeight: true,
    shadow: true,
  }),
  text: () => ({ ...base(280, 32), type: 'text', content: emptyDoc(), text: textStyle({ size: 18, lineHeight: 1.4 }) }),
  shape: () => ({
    ...base(176, 112),
    type: 'shape',
    shape: 'rounded',
    fill: 'surface',
    stroke: 'gray',
    strokeWidth: 1.5,
    strokeStyle: 'solid',
    radius: 14,
    content: emptyDoc(),
    text: textStyle({ size: 15, weight: 500, align: 'center', lineHeight: 1.4 }),
    verticalAlign: 'middle',
    shadow: false,
  }),
  connector: () => ({
    ...base(0, 0),
    type: 'connector',
    kind: 'curved',
    from: freeEndpoint({ x: 0, y: 0 }),
    to: freeEndpoint({ x: 160, y: 0 }),
    stroke: 'gray',
    strokeWidth: 2,
    strokeStyle: 'solid',
    startHead: 'none',
    endHead: 'arrow',
    label: '',
  }),
  drawing: () => ({ ...base(1, 1), type: 'drawing', strokes: [], naturalW: 1, naturalH: 1 }),
  image: () => ({
    ...base(320, 240),
    type: 'image',
    assetId: '',
    alt: '',
    naturalW: 320,
    naturalH: 240,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    radius: 10,
    lockRatio: true,
    shadow: false,
  }),
  file: () => ({
    ...base(280, 72),
    type: 'file',
    assetId: '',
    name: '',
    mime: 'application/octet-stream',
    size: 0,
    page: 1,
    pageCount: 0,
  }),
  checklist: () => ({
    ...base(280, 148),
    type: 'checklist',
    title: '',
    items: [{ id: createId(), text: '', done: false }],
    hideDone: false,
    color: 'accent',
  }),
  table: () => ({
    ...base(480, 120),
    type: 'table',
    columns: [160, 160, 160],
    rows: Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => tableCell())),
    headerRow: true,
    headerColumn: false,
  }),
  code: () => ({
    ...base(440, 168),
    type: 'code',
    code: '',
    language: 'typescript',
    lineNumbers: true,
    title: '',
  }),
};

export function createElement<T extends ElementType>(
  type: T,
  boardId: string,
  over: Partial<Omit<ElementOf<T>, 'type' | 'boardId'>> = {},
): ElementOf<T> {
  return { ...factories[type](), boardId, ...over } as unknown as ElementOf<T>;
}

/** Smallest size that keeps an element usable. */
export function minSize(el: Pick<BoardElement, 'type'>): { w: number; h: number } {
  switch (el.type) {
    case 'sticky':
      return { w: 96, h: 64 };
    case 'text':
      return { w: 48, h: 20 };
    case 'checklist':
      return { w: 180, h: 72 };
    case 'code':
      return { w: 200, h: 80 };
    case 'table':
      return { w: 120, h: 32 };
    case 'file':
      return { w: 180, h: 64 };
    default:
      return { w: 8, h: 8 };
  }
}

/** Elements whose height follows their content rather than the resize handles. */
export const hasIntrinsicHeight = (el: BoardElement): boolean =>
  el.type === 'text' || el.type === 'checklist' || el.type === 'table' || el.type === 'code';

export const isPdf = (el: Pick<ElementOf<'file'>, 'mime' | 'name'>) =>
  el.mime === 'application/pdf' || el.name.toLowerCase().endsWith('.pdf');
