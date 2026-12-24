import { getStroke } from 'perfect-freehand';
import type { Stroke } from '@/types/model';

const cache = new WeakMap<Stroke, string>();

export const strokeOptions = (brush: Stroke['brush'], size: number, last = true) => ({
  size,
  thinning: brush === 'pen' ? 0.55 : brush === 'pencil' ? 0.25 : 0,
  smoothing: 0.55,
  streamline: brush === 'highlighter' ? 0.6 : 0.42,
  simulatePressure: false,
  last,
  start: { cap: brush !== 'highlighter' },
  end: { cap: brush !== 'highlighter' },
});

const f = (n: number) => Math.round(n * 100) / 100;

/** Closed outline of a stroke with smooth joints. */
export function outlinePath(outline: number[][]): string {
  if (outline.length < 3) return '';
  let d = `M${f(outline[0]![0]!)} ${f(outline[0]![1]!)}Q`;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    d += `${f(a[0]!)} ${f(a[1]!)} ${f((a[0]! + b[0]!) / 2)} ${f((a[1]! + b[1]!) / 2)} `;
  }
  return `${d}Z`;
}

export function strokePath(stroke: Stroke): string {
  let d = cache.get(stroke);
  if (d === undefined) {
    const { brush, size, points } = stroke;
    if (points.length === 1) {
      const [x, y] = points[0]!;
      const r = size / 2;
      d = `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${size} 0a${r} ${r} 0 1 0 ${-size} 0Z`;
    } else d = outlinePath(getStroke(points, strokeOptions(brush, size)));
    cache.set(stroke, d);
  }
  return d;
}
