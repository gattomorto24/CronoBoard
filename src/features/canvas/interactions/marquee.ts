import { rectFromPoints } from '@/lib/geometry';
import { lookup, select, useEditor, withGroups } from '@/stores/editor';
import { resetInteraction, useInteraction } from '@/stores/interaction';
import { toBoard } from '@/stores/viewport';
import { touchesArea } from '../logic/bounds';
import { createEdgePan } from './edgePan';
import { DRAG_THRESHOLD, type Session } from './session';

export function marqueeSession(e: PointerEvent, onClick: (e: PointerEvent) => void): Session {
  const origin = toBoard(e.clientX, e.clientY);
  const base = e.shiftKey ? useEditor.getState().selection : [];
  let active = false;
  let last = e;
  const apply = () => {
    const area = rectFromPoints(origin, toBoard(last.clientX, last.clientY));
    const { elements, order } = useEditor.getState();
    const hits = order.filter((id) => !elements[id]!.locked && touchesArea(elements[id]!, area, lookup));
    select(withGroups([...new Set([...base, ...hits])]));
    useInteraction.setState({ mode: 'marquee', marquee: area });
  };
  const edge = createEdgePan(apply);
  return {
    move(ev) {
      last = ev;
      if (!active && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
      active = true;
      apply();
      edge.update(ev);
    },
    end(ev) {
      edge.stop();
      resetInteraction();
      if (!active) onClick(ev);
    },
    cancel() {
      edge.stop();
      resetInteraction();
    },
  };
}
