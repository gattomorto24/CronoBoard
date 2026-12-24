import { createElement, freeEndpoint, tableCell, textStyle } from '@/features/elements/defaults';
import { markup } from '@/features/text/doc';
import { createId } from '@/lib/id';
import type {
  ArrowHead,
  BoardElement,
  Brush,
  ChecklistElement,
  CodeElement,
  ColorValue,
  ConnectorElement,
  DrawingElement,
  Point,
  ShapeElement,
  Side,
  StickyElement,
  StrokeStyle,
  TableElement,
  TextElement,
  TextStyle,
} from '@/types/model';

interface TextOptions {
  size?: number;
  weight?: number;
  align?: TextStyle['align'];
  color?: ColorValue;
  font?: TextStyle['font'];
  lineHeight?: number;
}

const pickText = ({ size, weight, align, color, font, lineHeight }: TextOptions): Partial<TextStyle> => ({
  ...(size ? { size } : {}),
  ...(weight ? { weight } : {}),
  ...(align ? { align } : {}),
  ...(color ? { color } : {}),
  ...(font ? { font } : {}),
  ...(lineHeight ? { lineHeight } : {}),
});

/** Small layout language for boards that ship with the app. Text uses the markup from features/text/doc. */
export class Composer {
  readonly elements: BoardElement[] = [];

  private add<T extends BoardElement>(el: T): T {
    this.elements.push({ ...el, z: this.elements.length + 1 });
    return this.elements.at(-1) as T;
  }

  text(x: number, y: number, w: number, source: string, o: TextOptions = {}): TextElement {
    const text = textStyle({ size: 16, lineHeight: 1.45, ...pickText(o) });
    return this.add(createElement('text', '', { x, y, w, h: text.size * text.lineHeight, content: markup(source), text }));
  }

  note(x: number, y: number, w: number, source: string, o: TextOptions & { color?: ColorValue; h?: number; title?: string; rotation?: number } = {}): StickyElement {
    const { color, ...type } = o;
    return this.add(
      createElement('sticky', '', {
        x,
        y,
        w,
        h: o.h ?? w * 0.72,
        color: color ?? '#FFF1A8',
        title: o.title ?? null,
        rotation: o.rotation ?? 0,
        content: markup(source),
        text: textStyle({ size: 15, ...pickText(type) }),
      }),
    );
  }

  box(
    x: number,
    y: number,
    w: number,
    h: number,
    source: string,
    o: TextOptions & {
      shape?: ShapeElement['shape'];
      fill?: ColorValue | null;
      stroke?: ColorValue | null;
      strokeWidth?: number;
      strokeStyle?: StrokeStyle;
      radius?: number;
      vertical?: ShapeElement['verticalAlign'];
      shadow?: boolean;
      opacity?: number;
      rotation?: number;
    } = {},
  ): ShapeElement {
    return this.add(
      createElement('shape', '', {
        x,
        y,
        w,
        h,
        shape: o.shape ?? 'rounded',
        fill: o.fill === undefined ? 'surface' : o.fill,
        stroke: o.stroke === undefined ? 'line' : o.stroke,
        strokeWidth: o.strokeWidth ?? 1.5,
        strokeStyle: o.strokeStyle ?? 'solid',
        radius: o.radius ?? 14,
        content: markup(source),
        text: textStyle({ size: 15, weight: 500, align: 'center', lineHeight: 1.4, ...pickText(o) }),
        verticalAlign: o.vertical ?? 'middle',
        shadow: o.shadow ?? false,
        opacity: o.opacity ?? 1,
        rotation: o.rotation ?? 0,
      }),
    );
  }

  link(
    from: BoardElement | Point,
    to: BoardElement | Point,
    o: { from?: Side; to?: Side; kind?: ConnectorElement['kind']; stroke?: ColorValue; width?: number; style?: StrokeStyle; start?: ArrowHead; end?: ArrowHead; label?: string } = {},
  ): ConnectorElement {
    const end = (target: BoardElement | Point, side: Side | undefined) =>
      'id' in target ? { elementId: target.id, anchor: side ?? ('auto' as const), x: target.x + target.w / 2, y: target.y + target.h / 2 } : freeEndpoint(target);
    return this.add(
      createElement('connector', '', {
        kind: o.kind ?? 'curved',
        from: end(from, o.from),
        to: end(to, o.to),
        stroke: o.stroke ?? 'gray',
        strokeWidth: o.width ?? 2,
        strokeStyle: o.style ?? 'solid',
        startHead: o.start ?? 'none',
        endHead: o.end ?? 'arrow',
        label: o.label ?? '',
      }),
    );
  }

  /** Items starting with `x ` are already done. */
  list(x: number, y: number, w: number, title: string, items: string[], o: { color?: ColorValue } = {}): ChecklistElement {
    return this.add(
      createElement('checklist', '', {
        x,
        y,
        w,
        h: 70 + items.length * 30,
        title,
        items: items.map((i) => ({ id: createId(), text: i.replace(/^x /, ''), done: i.startsWith('x ') })),
        color: o.color ?? 'accent',
      }),
    );
  }

  /** Cells may start with `{token}` to set their fill. */
  table(x: number, y: number, columns: number[], rows: string[][], o: { headerColumn?: boolean; center?: boolean } = {}): TableElement {
    return this.add(
      createElement('table', '', {
        x,
        y,
        w: columns.reduce((a, b) => a + b, 0),
        h: rows.length * 38,
        columns,
        headerColumn: o.headerColumn ?? false,
        rows: rows.map((row) =>
          row.map((cell, i) => {
            const [, fill, text] = /^(?:\{([\w-]+)\})?(.*)$/s.exec(cell)!;
            return { ...tableCell(text), fill: fill ?? null, align: o.center && i > 0 ? ('center' as const) : ('left' as const) };
          }),
        ),
      }),
    );
  }

  code(x: number, y: number, w: number, title: string, language: string, code: string): CodeElement {
    return this.add(createElement('code', '', { x, y, w, h: 66 + code.split('\n').length * 20, title, language, code }));
  }

  /** Freehand stroke through a few points, smoothed so it looks drawn rather than plotted. */
  ink(points: [number, number][], o: { brush?: Brush; color?: ColorValue; size?: number; opacity?: number } = {}): DrawingElement {
    const dense: [number, number, number][] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!];
      for (let s = 0; s < 10; s++) {
        const u = s / 10;
        const spline = (a: number, b: number, c: number, d: number) =>
          0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
        const progress = (i + u) / (points.length - 1);
        dense.push([spline(p0[0], p1[0], p2[0], p3[0]), spline(p0[1], p1[1], p2[1], p3[1]), 0.45 + 0.3 * Math.sin(progress * Math.PI)]);
      }
    }
    const last = points.at(-1)!;
    dense.push([last[0], last[1], 0.4]);
    const size = o.size ?? 4;
    const pad = size;
    const x = Math.min(...dense.map((p) => p[0])) - pad;
    const y = Math.min(...dense.map((p) => p[1])) - pad;
    const w = Math.max(...dense.map((p) => p[0])) + pad - x;
    const h = Math.max(...dense.map((p) => p[1])) + pad - y;
    return this.add(
      createElement('drawing', '', {
        x,
        y,
        w,
        h,
        naturalW: w,
        naturalH: h,
        strokes: [{ brush: o.brush ?? 'pen', color: o.color ?? 'ink', size, opacity: o.opacity ?? 1, points: dense.map(([px, py, p]) => [px - x, py - y, p]) }],
      }),
    );
  }

  group(...items: BoardElement[]): void {
    const groupId = createId();
    const ids = new Set(items.map((i) => i.id));
    this.elements.forEach((el, i) => {
      if (ids.has(el.id)) this.elements[i] = { ...el, groupId };
    });
  }
}
