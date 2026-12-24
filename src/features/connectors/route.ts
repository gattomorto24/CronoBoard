import { center, distance, rotatePoint } from '@/lib/geometry';
import { clamp } from '@/lib/math';
import type { BoardElement, ConnectorElement, Endpoint, Id, Point, Rect, Side } from '@/types/model';

export type ElementLookup = (id: Id) => BoardElement | undefined;

export interface Route {
  /** SVG path for the line itself. */
  d: string;
  /** Flattened path, used for bounds, hit-testing and label placement. */
  points: Point[];
  start: Point;
  end: Point;
  /** Unit vectors pointing along the line, out of each tip. */
  startDir: Point;
  endDir: Point;
  mid: Point;
}

interface Port {
  p: Point;
  n: Point;
}

const GAP = 5;
const STUB = 22;
const CORNER = 10;

const NORMALS: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

export const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

const add = (a: Point, b: Point, k = 1): Point => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const unit = (from: Point, to: Point): Point => {
  const d = distance(from, to) || 1;
  return { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
};

/** Middle of a side in board space, following the element's rotation. */
export function sidePoint(el: Rect & { rotation: number }, side: Side): Point {
  const c = center(el);
  const n = NORMALS[side];
  return rotatePoint({ x: c.x + (n.x * el.w) / 2, y: c.y + (n.y * el.h) / 2 }, c, el.rotation);
}

function sidePort(el: BoardElement, side: Side): Port {
  const n = rotatePoint(NORMALS[side], { x: 0, y: 0 }, el.rotation);
  return { p: add(sidePoint(el, side), n, GAP), n };
}

function polygonOf(el: BoardElement): Point[] | null {
  if (el.type !== 'shape') return null;
  const { w, h } = el;
  switch (el.shape) {
    case 'triangle':
      return [{ x: 0, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }];
    case 'diamond':
      return [{ x: 0, y: -h / 2 }, { x: w / 2, y: 0 }, { x: 0, y: h / 2 }, { x: -w / 2, y: 0 }];
    case 'hexagon': {
      const inset = w * 0.24;
      return [
        { x: -w / 2 + inset, y: -h / 2 },
        { x: w / 2 - inset, y: -h / 2 },
        { x: w / 2, y: 0 },
        { x: w / 2 - inset, y: h / 2 },
        { x: -w / 2 + inset, y: h / 2 },
        { x: -w / 2, y: 0 },
      ];
    }
    default:
      return null;
  }
}

/** Where a ray from the element's centre towards `target` leaves its visible outline. */
export function outlinePoint(el: BoardElement, target: Point): Point {
  const c = center(el);
  const local = rotatePoint(target, c, -el.rotation);
  const dx = local.x - c.x;
  const dy = local.y - c.y;
  if (!dx && !dy) return c;
  let t: number;
  const polygon = polygonOf(el);
  if (el.type === 'shape' && (el.shape === 'circle' || el.shape === 'ellipse')) {
    t = 1 / Math.hypot(dx / (el.w / 2), dy / (el.h / 2));
  } else if (polygon) {
    t = Infinity;
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length]!;
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const det = dx * ey - dy * ex;
      if (!det) return;
      const along = (a.x * ey - a.y * ex) / det;
      const across = (a.x * dy - a.y * dx) / det;
      if (along > 0 && across >= 0 && across <= 1) t = Math.min(t, along);
    });
    if (t === Infinity) t = 0;
  } else {
    t = Math.min(dx ? el.w / 2 / Math.abs(dx) : Infinity, dy ? el.h / 2 / Math.abs(dy) : Infinity);
  }
  return rotatePoint({ x: c.x + dx * t, y: c.y + dy * t }, c, el.rotation);
}

/** Side of `from` that faces `to`, judged by the free space between the two boxes. */
export function facingSide(from: Rect, to: Rect): Side {
  const a = center(from);
  const b = center(to);
  const gapX = Math.max(to.x - (from.x + from.w), from.x - (to.x + to.w));
  const gapY = Math.max(to.y - (from.y + from.h), from.y - (to.y + to.h));
  if (gapX >= gapY) return b.x >= a.x ? 'right' : 'left';
  return b.y >= a.y ? 'bottom' : 'top';
}

function resolvePort(end: Endpoint, el: BoardElement | undefined, other: Rect, straight: boolean): Port {
  if (!el) {
    const p = { x: end.x, y: end.y };
    return { p, n: straight ? unit(p, center(other)) : NORMALS[facingSide({ ...p, w: 0, h: 0 }, other)] };
  }
  if (end.anchor !== 'auto') return sidePort(el, end.anchor);
  if (straight) {
    const target = center(other);
    const n = unit(center(el), target);
    return { p: add(outlinePoint(el, target), n, GAP), n };
  }
  return sidePort(el, facingSide(el, other));
}

const fmt = (n: number) => Math.round(n * 100) / 100;
const P = (p: Point) => `${fmt(p.x)} ${fmt(p.y)}`;

function elbowPoints(a: Port, b: Port): Point[] {
  const axis = (n: Point): Point =>
    Math.abs(n.x) >= Math.abs(n.y) ? { x: Math.sign(n.x) || 1, y: 0 } : { x: 0, y: Math.sign(n.y) || 1 };
  const n1 = axis(a.n);
  const n2 = axis(b.n);
  const s1 = add(a.p, n1, STUB);
  const s2 = add(b.p, n2, STUB);
  const horizontal = n1.x !== 0;
  const dot = n1.x * n2.x + n1.y * n2.y;
  if (dot === -1) {
    const room = (s2.x - s1.x) * n1.x + (s2.y - s1.y) * n1.y;
    if (room >= -STUB) {
      const m = horizontal ? (a.p.x + b.p.x) / 2 : (a.p.y + b.p.y) / 2;
      return horizontal
        ? [a.p, { x: m, y: a.p.y }, { x: m, y: b.p.y }, b.p]
        : [a.p, { x: a.p.x, y: m }, { x: b.p.x, y: m }, b.p];
    }
    const m = horizontal ? (a.p.y + b.p.y) / 2 : (a.p.x + b.p.x) / 2;
    return horizontal
      ? [a.p, s1, { x: s1.x, y: m }, { x: s2.x, y: m }, s2, b.p]
      : [a.p, s1, { x: m, y: s1.y }, { x: m, y: s2.y }, s2, b.p];
  }
  if (dot === 1) {
    if (horizontal) {
      const x = n1.x > 0 ? Math.max(s1.x, s2.x) : Math.min(s1.x, s2.x);
      return [a.p, { x, y: a.p.y }, { x, y: b.p.y }, b.p];
    }
    const y = n1.y > 0 ? Math.max(s1.y, s2.y) : Math.min(s1.y, s2.y);
    return [a.p, { x: a.p.x, y }, { x: b.p.x, y }, b.p];
  }
  const corner = horizontal ? { x: b.p.x, y: a.p.y } : { x: a.p.x, y: b.p.y };
  const ahead1 = (corner.x - a.p.x) * n1.x + (corner.y - a.p.y) * n1.y;
  const ahead2 = (corner.x - b.p.x) * n2.x + (corner.y - b.p.y) * n2.y;
  if (ahead1 > 0 && ahead2 > 0) return [a.p, corner, b.p];
  return [a.p, s1, horizontal ? { x: s1.x, y: s2.y } : { x: s2.x, y: s1.y }, s2, b.p];
}

function simplify(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const a = out.at(-2);
    const b = out.at(-1);
    if (b && distance(b, p) < 0.5) continue;
    if (a && b && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out.pop();
    out.push(p);
  }
  return out.length > 1 ? out : [points[0]!, points.at(-1)!];
}

function roundedPath(points: Point[]): string {
  let d = `M${P(points[0]!)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const prev = points[i - 1]!;
    const next = points[i + 1]!;
    const r = Math.min(CORNER, distance(prev, p) / 2, distance(p, next) / 2);
    d += `L${P(add(p, unit(p, prev), r))}Q${P(p)} ${P(add(p, unit(p, next), r))}`;
  }
  return `${d}L${P(points.at(-1)!)}`;
}

/** Point halfway along a polyline, by length. */
export function midpoint(points: Point[]): Point {
  const lengths = points.slice(1).map((p, i) => distance(points[i]!, p));
  let left = lengths.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (left <= len) return add(points[i]!, unit(points[i]!, points[i + 1]!), left);
    left -= len;
  }
  return points.at(-1)!;
}

export function routeConnector(c: ConnectorElement, lookup: ElementLookup): Route {
  const fromEl = c.from.elementId ? lookup(c.from.elementId) : undefined;
  const toEl = c.to.elementId ? lookup(c.to.elementId) : undefined;
  const boxOf = (end: Endpoint, el: BoardElement | undefined): Rect => el ?? { x: end.x, y: end.y, w: 0, h: 0 };
  const straight = c.kind === 'straight';
  const a = resolvePort(c.from, fromEl, boxOf(c.to, toEl), straight);
  const b = resolvePort(c.to, toEl, boxOf(c.from, fromEl), straight);

  if (c.kind === 'curved') {
    const k = clamp(distance(a.p, b.p) * 0.42, 12, 180);
    const c1 = add(a.p, a.n, k);
    const c2 = add(b.p, b.n, k);
    const points = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      const u = 1 - t;
      const at = (p0: number, p1: number, p2: number, p3: number) =>
        u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
      return { x: at(a.p.x, c1.x, c2.x, b.p.x), y: at(a.p.y, c1.y, c2.y, b.p.y) };
    });
    return {
      d: `M${P(a.p)}C${P(c1)} ${P(c2)} ${P(b.p)}`,
      points,
      start: a.p,
      end: b.p,
      startDir: { x: -a.n.x, y: -a.n.y },
      endDir: { x: -b.n.x, y: -b.n.y },
      mid: points[12]!,
    };
  }

  const points = c.kind === 'elbow' ? simplify(elbowPoints(a, b)) : [a.p, b.p];
  return {
    d: roundedPath(points),
    points,
    start: points[0]!,
    end: points.at(-1)!,
    startDir: unit(points[1]!, points[0]!),
    endDir: unit(points.at(-2)!, points.at(-1)!),
    mid: midpoint(points),
  };
}

/** Path for an arrow tip at `tip`, pointing along `dir`. */
export function headPath(head: ConnectorElement['endHead'], tip: Point, dir: Point, strokeWidth: number): string {
  const size = 6 + strokeWidth * 2.2;
  const at = (along: number, across: number): Point => ({
    x: tip.x + dir.x * along - dir.y * across,
    y: tip.y + dir.y * along + dir.x * across,
  });
  switch (head) {
    case 'arrow':
      return `M${P(at(-size, -size * 0.62))}L${P(tip)}L${P(at(-size, size * 0.62))}`;
    case 'triangle':
      return `M${P(at(-size, -size * 0.55))}L${P(at(1, 0))}L${P(at(-size, size * 0.55))}Z`;
    case 'dot': {
      const r = size * 0.42;
      const l = at(-r, 0);
      return `M${fmt(l.x - r)} ${fmt(l.y)}a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(r * 2)} 0a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-r * 2)} 0Z`;
    }
    default:
      return '';
  }
}

export const dashArray = (style: ConnectorElement['strokeStyle'], width: number): number[] =>
  style === 'dashed' ? [width * 3.5, width * 3] : style === 'dotted' ? [0.01, width * 2.4] : [];
