import { center, rotatePoint } from '@/lib/geometry';
import { hasIntrinsicHeight, minSize } from '@/features/elements/defaults';
import type { BoardElement, Point, Rect } from '@/types/model';

export type Handle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export function translate<T extends BoardElement>(el: T, dx: number, dy: number): T {
  if (el.type === 'connector') {
    const move = (e: typeof el.from) => ({ ...e, x: e.x + dx, y: e.y + dy });
    return { ...el, from: move(el.from), to: move(el.to) };
  }
  return { ...el, x: el.x + dx, y: el.y + dy };
}

export interface ResizeOptions {
  keepRatio: boolean;
  fromCenter: boolean;
}

/**
 * New box for a rotated rectangle whose `handle` is dragged to `pointer`.
 * The opposite corner stays put on screen, whatever the rotation.
 */
export function resizeRect(
  start: Rect,
  rotation: number,
  handle: Handle,
  pointer: Point,
  min: { w: number; h: number },
  { keepRatio, fromCenter }: ResizeOptions,
): Rect {
  const c = center(start);
  const local = rotatePoint(pointer, c, -rotation);
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  const anchor = { x: c.x - (sx * start.w) / 2, y: c.y - (sy * start.h) / 2 };

  let w = sx ? (fromCenter ? (local.x - c.x) * sx * 2 : (local.x - anchor.x) * sx) : start.w;
  let h = sy ? (fromCenter ? (local.y - c.y) * sy * 2 : (local.y - anchor.y) * sy) : start.h;
  w = Math.max(min.w, w);
  h = Math.max(min.h, h);
  if (keepRatio && start.w && start.h) {
    const ratio = start.w / start.h;
    const scale = sx && sy ? Math.max(w / start.w, h / start.h) : sx ? w / start.w : h / start.h;
    w = start.w * scale;
    h = w / ratio;
  }

  const localCenter = fromCenter
    ? c
    : { x: sx ? anchor.x + (sx * w) / 2 : c.x, y: sy ? anchor.y + (sy * h) / 2 : c.y };
  const next = rotatePoint(localCenter, c, rotation);
  return { x: next.x - w / 2, y: next.y - h / 2, w, h };
}

/** Fits an element into a new box, scaling only what should scale. */
export function applyBox<T extends BoardElement>(el: T, box: Rect): T {
  if (el.type === 'table') {
    const k = box.w / el.w;
    return { ...el, ...box, h: el.h, columns: el.columns.map((c) => c * k) };
  }
  if (hasIntrinsicHeight(el)) return { ...el, x: box.x, y: box.y, w: box.w };
  return { ...el, ...box };
}

/** Scales a multi-selection from one bounding box to another. Text keeps its size. */
export function scaleElement<T extends BoardElement>(el: T, from: Rect, to: Rect): T {
  const kx = from.w ? to.w / from.w : 1;
  const ky = from.h ? to.h / from.h : 1;
  const map = (p: Point): Point => ({ x: to.x + (p.x - from.x) * kx, y: to.y + (p.y - from.y) * ky });
  if (el.type === 'connector') {
    return { ...el, from: { ...el.from, ...map(el.from) }, to: { ...el.to, ...map(el.to) } };
  }
  const c = map(center(el));
  // For elements lying on their side, width follows the vertical scale.
  const sideways = Math.abs(Math.sin((el.rotation * Math.PI) / 180)) > 0.7;
  const min = minSize(el);
  let w = Math.max(min.w, el.w * (sideways ? ky : kx));
  let h = Math.max(min.h, el.h * (sideways ? kx : ky));
  const locked = (el.type === 'image' && el.lockRatio) || (el.type === 'shape' && el.shape === 'circle');
  if (locked) {
    const k = Math.min(w / el.w, h / el.h);
    w = el.w * k;
    h = el.h * k;
  }
  if (hasIntrinsicHeight(el)) h = el.h;
  return applyBox(el, { x: c.x - w / 2, y: c.y - h / 2, w, h });
}

export function rotateAround<T extends BoardElement>(el: T, pivot: Point, degrees: number): T {
  if (el.type === 'connector') {
    return {
      ...el,
      from: { ...el.from, ...rotatePoint(el.from, pivot, degrees) },
      to: { ...el.to, ...rotatePoint(el.to, pivot, degrees) },
    };
  }
  const c = rotatePoint(center(el), pivot, degrees);
  const rotation = (((el.rotation + degrees) % 360) + 360) % 360;
  return { ...el, x: c.x - el.w / 2, y: c.y - el.h / 2, rotation };
}
