import { useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import type { BoardElement, Id } from '@/types/model';

/** The element as it should look right now: mid-gesture if there is one, stored otherwise. */
export function useElement(id: Id | null): BoardElement | undefined {
  const preview = useInteraction((s) => (id ? s.preview[id] : undefined));
  const stored = useEditor((s) => (id ? s.elements[id] : undefined));
  return preview ?? stored;
}

export const liveElement = (id: Id): BoardElement | undefined =>
  useInteraction.getState().preview[id] ?? useEditor.getState().elements[id];
