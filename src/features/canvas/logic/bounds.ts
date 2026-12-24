import { boundsOfPoints, inflate, polylineIntersectsRect, rotatedBounds, rotatedIntersectsRect, unionRects } from '@/lib/geometry';
import { routeConnector, type ElementLookup } from '@/features/connectors/route';
import type { BoardElement, Rect } from '@/types/model';

/** Axis-aligned bounds in board space, including rotation and connector routing. */
export function elementBounds(el: BoardElement, lookup: ElementLookup): Rect {
  if (el.type === 'connector') return inflate(boundsOfPoints(routeConnector(el, lookup).points)!, el.strokeWidth * 2 + 4);
  return rotatedBounds(el, el.rotation);
}

export const boundsOf = (elements: BoardElement[], lookup: ElementLookup): Rect | null =>
  unionRects(elements.map((el) => elementBounds(el, lookup)));

export function touchesArea(el: BoardElement, area: Rect, lookup: ElementLookup): boolean {
  if (el.type === 'connector') return polylineIntersectsRect(routeConnector(el, lookup).points, area);
  return rotatedIntersectsRect(el, el.rotation, area);
}
