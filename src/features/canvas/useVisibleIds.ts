import { useEffect, useState } from 'react';
import { containsRect, intersects } from '@/lib/geometry';
import { lookup, useEditor } from '@/stores/editor';
import { useViewport, visibleRect } from '@/stores/viewport';
import type { BoardElement, Id, Rect } from '@/types/model';
import { elementBounds } from './logic/bounds';

const MARGIN = 500;
/** Elements mounted per frame. Zooming out on a full board would otherwise freeze for a moment. */
const BUDGET = 60;
const boxes = new WeakMap<BoardElement, Rect>();

function boundsFor(el: BoardElement): Rect {
  // Connectors depend on other elements, so only the rest can be cached by identity.
  if (el.type === 'connector') return elementBounds(el, lookup);
  let box = boxes.get(el);
  if (!box) boxes.set(el, (box = elementBounds(el, lookup)));
  return box;
}

/**
 * Viewport culling. Returns the elements near the screen, back to front. While the camera
 * stays inside the area computed last time nothing is recalculated, so most frames of a
 * pan do no React work at all.
 */
export function useVisibleIds(): Id[] {
  const [ids, setIds] = useState<Id[]>([]);
  useEffect(() => {
    let covered: Rect | null = null;
    let coveredZoom = 0;
    let frame = 0;
    let shown = new Set<Id>();
    const compute = () => {
      frame = 0;
      const { elements, order, selection, editingId } = useEditor.getState();
      covered = visibleRect(MARGIN);
      coveredZoom = useViewport.getState().zoom;
      const area = covered;
      const keep = new Set(selection);
      if (editingId) keep.add(editingId);
      let budget = shown.size ? BUDGET : Infinity;
      const next = order.filter((id) => {
        if (keep.has(id)) return true;
        if (!intersects(boundsFor(elements[id]!), area)) return false;
        return shown.has(id) || budget-- > 0;
      });
      shown = new Set(next);
      if (budget < 0) schedule();
      setIds((prev) => (prev.length === next.length && prev.every((id, i) => id === next[i]) ? prev : next));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(compute);
    };
    const offView = useViewport.subscribe((v) => {
      const stale = !covered || !containsRect(covered, visibleRect(80)) || v.zoom > coveredZoom * 2;
      if (stale) schedule();
    });
    const offEditor = useEditor.subscribe((s, p) => {
      // A new element has to exist before the next key press, or the first letters are lost.
      if (s.order !== p.order) {
        cancelAnimationFrame(frame);
        compute();
      } else if (s.elements !== p.elements || s.selection !== p.selection || s.editingId !== p.editingId) schedule();
    });
    compute();
    return () => {
      cancelAnimationFrame(frame);
      offView();
      offEditor();
    };
  }, []);
  return ids;
}
