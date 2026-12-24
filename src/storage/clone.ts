import { createId } from '@/lib/id';
import type { BoardElement, Endpoint, Id } from '@/types/model';

/** Copies elements with fresh ids, keeping groups and connectors wired to each other. */
export function cloneElements(elements: BoardElement[], boardId: Id, assetIds?: Map<Id, Id>): BoardElement[] {
  const ids = new Map(elements.map((el) => [el.id, createId()]));
  const groups = new Map<Id, Id>();
  const now = Date.now();
  const rewire = (e: Endpoint): Endpoint => ({ ...e, elementId: e.elementId ? (ids.get(e.elementId) ?? null) : null });
  return elements.map((el) => {
    let groupId: Id | null = null;
    if (el.groupId) {
      groupId = groups.get(el.groupId) ?? createId();
      groups.set(el.groupId, groupId);
    }
    const copy = { ...el, id: ids.get(el.id)!, boardId, groupId, createdAt: now, updatedAt: now };
    if (copy.type === 'connector') return { ...copy, from: rewire(copy.from), to: rewire(copy.to) };
    if (copy.type === 'image' || copy.type === 'file') {
      return { ...copy, assetId: assetIds?.get(copy.assetId) ?? copy.assetId };
    }
    return copy;
  });
}
