import { HEX_PATTERN, isColorToken } from '@/design-system/tokens';
import { createElement, minSize } from '@/features/elements/defaults';
import { createId, ID_PATTERN } from '@/lib/id';
import { clamp } from '@/lib/math';
import type {
  Board,
  BoardElement,
  CanvasConfig,
  ElementBase,
  ElementType,
  Endpoint,
  Folder,
  Stroke,
  TextStyle,
} from '@/types/model';
import { SCHEMA_VERSION } from '@/types/model';
import { sanitizeDoc } from './richtext';

/**
 * Everything that enters the database from outside goes through here.
 * Unknown fields are dropped, numbers are clamped, and enums fall back to defaults,
 * so a damaged or hostile file can never produce an element the editor cannot handle.
 */

type Raw = Record<string, unknown>;

const LIMIT = 10_000_000;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const num = (v: unknown, fallback: number, min = -LIMIT, max = LIMIT) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
const str = (v: unknown, fallback = '', max = 100_000) => (typeof v === 'string' ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const id = (v: unknown) => (typeof v === 'string' && ID_PATTERN.test(v) ? v : null);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;
const color = (v: unknown, fallback: string) =>
  typeof v === 'string' && (isColorToken(v) || HEX_PATTERN.test(v)) ? v : fallback;
const colorOrNull = (v: unknown, fallback: string | null) => (v === null ? null : fallback === null ? color(v, '') || null : color(v, fallback));
const list = (v: unknown, max = 20_000): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

const TYPES: ElementType[] = ['sticky', 'text', 'shape', 'connector', 'drawing', 'image', 'file', 'checklist', 'table', 'code'];

function text(raw: unknown, d: TextStyle): TextStyle {
  const r = obj(raw);
  return {
    font: oneOf(r['font'], ['sans', 'serif', 'mono'], d.font),
    size: num(r['size'], d.size, 6, 400),
    weight: num(r['weight'], d.weight, 100, 900),
    align: oneOf(r['align'], ['left', 'center', 'right', 'justify'], d.align),
    lineHeight: num(r['lineHeight'], d.lineHeight, 0.8, 4),
    color: colorOrNull(r['color'] ?? null, null),
  };
}

function endpoint(raw: unknown): Endpoint {
  const r = obj(raw);
  return {
    elementId: id(r['elementId']),
    anchor: oneOf(r['anchor'], ['auto', 'top', 'right', 'bottom', 'left'], 'auto'),
    x: num(r['x'], 0),
    y: num(r['y'], 0),
  };
}

function stroke(raw: unknown): Stroke | null {
  const r = obj(raw);
  const points = list(r['points'], 50_000).flatMap((p): [number, number, number][] => {
    if (!Array.isArray(p)) return [];
    return [[num(p[0], 0), num(p[1], 0), num(p[2], 0.5, 0, 1)]];
  });
  if (!points.length) return null;
  return {
    brush: oneOf(r['brush'], ['pen', 'pencil', 'highlighter'], 'pen'),
    color: color(r['color'], 'ink'),
    size: num(r['size'], 4, 0.5, 200),
    opacity: num(r['opacity'], 1, 0.05, 1),
    points,
  };
}

export function sanitizeElement(raw: unknown, boardId: string): BoardElement | null {
  const r = obj(raw);
  const type = r['type'] as ElementType;
  const elementId = id(r['id']);
  if (!TYPES.includes(type) || !elementId) return null;
  const min = minSize({ type });
  const now = Date.now();
  const base: Omit<ElementBase, 'boardId'> = {
    id: elementId,
    x: num(r['x'], 0),
    y: num(r['y'], 0),
    w: num(r['w'], 200, type === 'connector' ? 0 : Math.min(min.w, 1), 100_000),
    h: num(r['h'], 100, type === 'connector' ? 0 : Math.min(min.h, 1), 100_000),
    rotation: num(r['rotation'], 0, -360, 360),
    z: num(r['z'], 0),
    opacity: num(r['opacity'], 1, 0.05, 1),
    locked: bool(r['locked'], false),
    groupId: id(r['groupId']),
    createdAt: num(r['createdAt'], now, 0, Number.MAX_SAFE_INTEGER),
    updatedAt: num(r['updatedAt'], now, 0, Number.MAX_SAFE_INTEGER),
  };

  switch (type) {
    case 'sticky': {
      const d = createElement('sticky', boardId);
      return {
        ...d,
        ...base,
        color: color(r['color'], d.color),
        title: r['title'] === null || r['title'] === undefined ? null : str(r['title'], '', 500),
        content: sanitizeDoc(r['content']),
        text: text(r['text'], d.text),
        autoHeight: bool(r['autoHeight'], true),
        shadow: bool(r['shadow'], true),
      };
    }
    case 'text': {
      const d = createElement('text', boardId);
      return { ...d, ...base, content: sanitizeDoc(r['content']), text: text(r['text'], d.text) };
    }
    case 'shape': {
      const d = createElement('shape', boardId);
      return {
        ...d,
        ...base,
        shape: oneOf(r['shape'], ['rectangle', 'rounded', 'circle', 'ellipse', 'triangle', 'diamond', 'hexagon'], 'rounded'),
        fill: colorOrNull(r['fill'], d.fill),
        stroke: colorOrNull(r['stroke'], d.stroke),
        strokeWidth: num(r['strokeWidth'], d.strokeWidth, 0, 64),
        strokeStyle: oneOf(r['strokeStyle'], ['solid', 'dashed', 'dotted'], 'solid'),
        radius: num(r['radius'], d.radius, 0, 1000),
        content: sanitizeDoc(r['content']),
        text: text(r['text'], d.text),
        verticalAlign: oneOf(r['verticalAlign'], ['top', 'middle', 'bottom'], 'middle'),
        shadow: bool(r['shadow'], false),
      };
    }
    case 'connector': {
      const d = createElement('connector', boardId);
      const heads = ['none', 'arrow', 'triangle', 'dot'] as const;
      return {
        ...d,
        ...base,
        kind: oneOf(r['kind'], ['straight', 'curved', 'elbow'], 'curved'),
        from: endpoint(r['from']),
        to: endpoint(r['to']),
        stroke: color(r['stroke'], d.stroke),
        strokeWidth: num(r['strokeWidth'], d.strokeWidth, 0.5, 64),
        strokeStyle: oneOf(r['strokeStyle'], ['solid', 'dashed', 'dotted'], 'solid'),
        startHead: oneOf(r['startHead'], heads, 'none'),
        endHead: oneOf(r['endHead'], heads, 'arrow'),
        label: str(r['label'], '', 500),
      };
    }
    case 'drawing': {
      const strokes = list(r['strokes']).map(stroke).filter((s) => s !== null);
      if (!strokes.length) return null;
      return {
        ...createElement('drawing', boardId),
        ...base,
        strokes,
        naturalW: num(r['naturalW'], base.w, 0.01),
        naturalH: num(r['naturalH'], base.h, 0.01),
      };
    }
    case 'image': {
      const assetId = id(r['assetId']);
      if (!assetId) return null;
      const crop = obj(r['crop']);
      const x = num(crop['x'], 0, 0, 0.99);
      const y = num(crop['y'], 0, 0, 0.99);
      return {
        ...createElement('image', boardId),
        ...base,
        assetId,
        alt: str(r['alt'], '', 1000),
        naturalW: num(r['naturalW'], base.w, 1),
        naturalH: num(r['naturalH'], base.h, 1),
        crop: { x, y, w: num(crop['w'], 1, 0.01, 1 - x), h: num(crop['h'], 1, 0.01, 1 - y) },
        radius: num(r['radius'], 10, 0, 1000),
        lockRatio: bool(r['lockRatio'], true),
        shadow: bool(r['shadow'], false),
      };
    }
    case 'file': {
      const assetId = id(r['assetId']);
      if (!assetId) return null;
      return {
        ...createElement('file', boardId),
        ...base,
        assetId,
        name: str(r['name'], 'File', 255),
        mime: str(r['mime'], 'application/octet-stream', 127),
        size: num(r['size'], 0, 0, Number.MAX_SAFE_INTEGER),
        page: Math.round(num(r['page'], 1, 1)),
        pageCount: Math.round(num(r['pageCount'], 0, 0)),
      };
    }
    case 'checklist':
      return {
        ...createElement('checklist', boardId),
        ...base,
        title: str(r['title'], '', 500),
        items: list(r['items'], 2000).map((i) => {
          const item = obj(i);
          return { id: id(item['id']) ?? createId(), text: str(item['text'], '', 5000), done: bool(item['done'], false) };
        }),
        hideDone: bool(r['hideDone'], false),
        color: color(r['color'], 'accent'),
      };
    case 'table': {
      const columns = list(r['columns'], 100).map((c) => num(c, 120, 24, 10_000));
      if (!columns.length) return null;
      const rows = list(r['rows'], 2000).map((row) => {
        const cells = list(row, 100);
        return columns.map((_, i) => {
          const cell = obj(cells[i]);
          return {
            text: str(cell['text'], '', 10_000),
            fill: colorOrNull(cell['fill'] ?? null, null),
            align: oneOf(cell['align'], ['left', 'center', 'right'], 'left'),
          };
        });
      });
      if (!rows.length) return null;
      return {
        ...createElement('table', boardId),
        ...base,
        w: columns.reduce((a, b) => a + b, 0),
        columns,
        rows,
        headerRow: bool(r['headerRow'], true),
        headerColumn: bool(r['headerColumn'], false),
      };
    }
    case 'code':
      return {
        ...createElement('code', boardId),
        ...base,
        code: str(r['code']),
        language: str(r['language'], 'plaintext', 40),
        lineNumbers: bool(r['lineNumbers'], true),
        title: str(r['title'], '', 200),
      };
  }
}

export const DEFAULT_CANVAS: CanvasConfig = { grid: 'dots', gridSize: 24, snapToGrid: false, smartGuides: true };

export function sanitizeCanvas(raw: unknown): CanvasConfig {
  const r = obj(raw);
  return {
    grid: oneOf(r['grid'], ['dots', 'grid', 'lines', 'blank'], 'dots'),
    gridSize: num(r['gridSize'], 24, 8, 120),
    snapToGrid: bool(r['snapToGrid'], false),
    smartGuides: bool(r['smartGuides'], true),
  };
}

export function sanitizeBoard(raw: unknown): Board | null {
  const r = obj(raw);
  const boardId = id(r['id']);
  if (!boardId) return null;
  const now = Date.now();
  const v = r['viewport'] ? obj(r['viewport']) : null;
  const time = (value: unknown) => num(value, now, 0, Number.MAX_SAFE_INTEGER);
  return {
    id: boardId,
    workspaceId: id(r['workspaceId']) ?? 'default',
    name: str(r['name'], 'Untitled board', 200) || 'Untitled board',
    color: oneOf(r['color'], ['gray', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'pink'], 'blue'),
    folderId: id(r['folderId']),
    favorite: bool(r['favorite'], false),
    canvas: sanitizeCanvas(r['canvas']),
    viewport: v ? { x: num(v['x'], 0), y: num(v['y'], 0), zoom: num(v['zoom'], 1, 0.1, 4) } : null,
    createdAt: time(r['createdAt']),
    updatedAt: time(r['updatedAt']),
    openedAt: r['openedAt'] === null ? null : time(r['openedAt']),
    trashedAt: r['trashedAt'] ? time(r['trashedAt']) : null,
    elementCount: num(r['elementCount'], 0, 0),
    schemaVersion: SCHEMA_VERSION,
  };
}

export function sanitizeFolder(raw: unknown): Folder | null {
  const r = obj(raw);
  const folderId = id(r['id']);
  if (!folderId) return null;
  return {
    id: folderId,
    workspaceId: id(r['workspaceId']) ?? 'default',
    name: str(r['name'], 'Folder', 100) || 'Folder',
    icon: oneOf(r['icon'], ['folder', 'user', 'school', 'briefcase', 'layers'], 'folder'),
    order: num(r['order'], 0),
    createdAt: num(r['createdAt'], Date.now(), 0, Number.MAX_SAFE_INTEGER),
  };
}
