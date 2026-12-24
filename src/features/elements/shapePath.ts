import type { ShapeElement } from '@/types/model';

const f = (n: number) => Math.round(n * 100) / 100;

function roundedPolygon(points: [number, number][], radius: number): string {
  const n = points.length;
  return `${points
    .map((p, i) => {
      const a = points[(i + n - 1) % n]!;
      const b = points[(i + 1) % n]!;
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1;
      const lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      const r = Math.min(radius, la / 2.2, lb / 2.2);
      const from = [p[0] + ((a[0] - p[0]) / la) * r, p[1] + ((a[1] - p[1]) / la) * r];
      const to = [p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r];
      return `${i ? 'L' : 'M'}${f(from[0]!)} ${f(from[1]!)}Q${f(p[0])} ${f(p[1])} ${f(to[0]!)} ${f(to[1]!)}`;
    })
    .join('')}Z`;
}

/** Outline of a shape in its own coordinate space, inset so the stroke stays inside the box. */
export function shapePath(el: Pick<ShapeElement, 'shape' | 'w' | 'h' | 'radius' | 'strokeWidth' | 'stroke'>): string {
  const inset = el.stroke ? el.strokeWidth / 2 : 0;
  const x0 = inset;
  const y0 = inset;
  const w = Math.max(0.1, el.w - inset * 2);
  const h = Math.max(0.1, el.h - inset * 2);
  const x1 = x0 + w;
  const y1 = y0 + h;
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  switch (el.shape) {
    case 'circle':
    case 'ellipse':
      return `M${f(x0)} ${f(cy)}a${f(w / 2)} ${f(h / 2)} 0 1 1 ${f(w)} 0a${f(w / 2)} ${f(h / 2)} 0 1 1 ${f(-w)} 0Z`;
    case 'triangle':
      return roundedPolygon([[cx, y0], [x1, y1], [x0, y1]], el.radius);
    case 'diamond':
      return roundedPolygon([[cx, y0], [x1, cy], [cx, y1], [x0, cy]], el.radius);
    case 'hexagon': {
      const i = w * 0.24;
      return roundedPolygon([[x0 + i, y0], [x1 - i, y0], [x1, cy], [x1 - i, y1], [x0 + i, y1], [x0, cy]], el.radius);
    }
    default: {
      const r = Math.min(el.shape === 'rectangle' ? 0 : el.radius, w / 2, h / 2);
      if (!r) return `M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z`;
      const a = `a${f(r)} ${f(r)} 0 0 1`;
      return `M${f(x0 + r)} ${f(y0)}H${f(x1 - r)}${a}${f(r)} ${f(r)}V${f(y1 - r)}${a}${f(-r)} ${f(r)}H${f(x0 + r)}${a}${f(-r)} ${f(-r)}V${f(y0 + r)}${a}${f(r)} ${f(-r)}Z`;
    }
  }
}

/** Area where a label fits comfortably, as fractions of the box: `[left, top, right, bottom]` insets. */
export function labelInsets(shape: ShapeElement['shape']): [number, number, number, number] {
  switch (shape) {
    case 'triangle':
      return [0.22, 0.42, 0.22, 0.06];
    case 'diamond':
      return [0.22, 0.2, 0.22, 0.2];
    case 'hexagon':
      return [0.14, 0.06, 0.14, 0.06];
    case 'circle':
    case 'ellipse':
      return [0.13, 0.13, 0.13, 0.13];
    default:
      return [0, 0, 0, 0];
  }
}

/** Space around the label, [horizontal, vertical]. Large rounded cards need more than small chips, and thin tags hardly any. */
export function labelPadding(el: Pick<ShapeElement, 'w' | 'h' | 'radius' | 'shape'>): [number, number] {
  const wish = el.shape === 'rounded' ? Math.min(el.radius * 1.1, 24) : 12;
  const within = (side: number) => Math.round(Math.max(Math.min(10, side * 0.14), Math.min(wish, side * 0.1)));
  return [within(el.w), within(el.h)];
}
