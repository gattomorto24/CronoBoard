import type { ElementLookup } from '@/features/connectors/route';
import type { BoardElement, Id, Rect } from '@/types/model';
import { boundsOf } from './bounds';
import { translate } from './transform';

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

interface Unit {
  elements: BoardElement[];
  bounds: Rect;
}

/** Groups move as one block; everything else is its own unit. */
function toUnits(elements: BoardElement[], lookup: ElementLookup): Unit[] {
  const map = new Map<Id, BoardElement[]>();
  for (const el of elements) {
    const key = el.groupId ?? el.id;
    map.set(key, [...(map.get(key) ?? []), el]);
  }
  return [...map.values()].map((els) => ({ elements: els, bounds: boundsOf(els, lookup)! }));
}

export function align(elements: BoardElement[], mode: AlignMode, lookup: ElementLookup): BoardElement[] {
  const units = toUnits(elements, lookup);
  if (units.length < 2) return [];
  const all = boundsOf(elements, lookup)!;
  return units.flatMap(({ elements: els, bounds: b }) => {
    let dx = 0;
    let dy = 0;
    if (mode === 'left') dx = all.x - b.x;
    if (mode === 'center') dx = all.x + all.w / 2 - (b.x + b.w / 2);
    if (mode === 'right') dx = all.x + all.w - (b.x + b.w);
    if (mode === 'top') dy = all.y - b.y;
    if (mode === 'middle') dy = all.y + all.h / 2 - (b.y + b.h / 2);
    if (mode === 'bottom') dy = all.y + all.h - (b.y + b.h);
    return dx || dy ? els.map((el) => translate(el, dx, dy)) : [];
  });
}

export function distribute(elements: BoardElement[], axis: 'x' | 'y', lookup: ElementLookup): BoardElement[] {
  const size = axis === 'x' ? 'w' : 'h';
  const units = toUnits(elements, lookup).sort((a, b) => a.bounds[axis] - b.bounds[axis]);
  if (units.length < 3) return [];
  const first = units[0]!.bounds;
  const last = units.at(-1)!.bounds;
  const total = last[axis] + last[size] - first[axis];
  const gap = (total - units.reduce((sum, u) => sum + u.bounds[size], 0)) / (units.length - 1);
  let cursor = first[axis];
  return units.flatMap(({ elements: els, bounds }) => {
    const d = cursor - bounds[axis];
    cursor += bounds[size] + gap;
    return Math.abs(d) > 0.01 ? els.map((el) => translate(el, axis === 'x' ? d : 0, axis === 'y' ? d : 0)) : [];
  });
}

export type OrderMode = 'front' | 'back' | 'forward' | 'backward';

/** Returns only the elements whose `z` has to change. `ordered` is the full board, back to front. */
export function reorder(ordered: BoardElement[], ids: Set<Id>, mode: OrderMode): BoardElement[] {
  const moving = ordered.filter((el) => ids.has(el.id));
  const rest = ordered.filter((el) => !ids.has(el.id));
  if (!moving.length || !rest.length) return [];
  let index: number;
  if (mode === 'front') index = rest.length;
  else if (mode === 'back') index = 0;
  else if (mode === 'forward') {
    const top = ordered.findLastIndex((el) => ids.has(el.id));
    const next = ordered.slice(top + 1).find((el) => !ids.has(el.id));
    index = next ? rest.indexOf(next) + 1 : rest.length;
  } else {
    const bottom = ordered.findIndex((el) => ids.has(el.id));
    const prev = ordered.slice(0, bottom).findLast((el) => !ids.has(el.id));
    index = prev ? rest.indexOf(prev) : 0;
  }
  const next = [...rest.slice(0, index), ...moving, ...rest.slice(index)];
  return next.flatMap((el, i) => (el.z === i + 1 ? [] : [{ ...el, z: i + 1 }]));
}
