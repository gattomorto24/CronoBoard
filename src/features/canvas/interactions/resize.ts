import { center } from '@/lib/geometry';
import { normalizeAngle, snap } from '@/lib/math';
import { minSize } from '@/features/elements/defaults';
import { change, lookup, useEditor, withGroups } from '@/stores/editor';
import { resetInteraction, useInteraction } from '@/stores/interaction';
import { toBoard, useViewport } from '@/stores/viewport';
import type { BoardElement, Rect } from '@/types/model';
import { boundsOf } from '../logic/bounds';
import { edgeGuides, snapEdge, type Guide } from '../logic/snapping';
import { applyBox, resizeRect, rotateAround, scaleElement, type Handle } from '../logic/transform';
import { snapTargets } from './move';
import type { Session } from './session';

const editable = (): BoardElement[] => {
  const { elements, selection } = useEditor.getState();
  return withGroups(selection).flatMap((id) => (elements[id] && !elements[id].locked ? [elements[id]] : []));
};

const commitPreview = () => {
  change(Object.values(useInteraction.getState().preview));
  resetInteraction();
};

export const locksRatio = (el: BoardElement) =>
  (el.type === 'image' && el.lockRatio) || (el.type === 'shape' && el.shape === 'circle') || el.type === 'drawing';

export function resizeSession(e: PointerEvent, handle: Handle): Session {
  const items = editable();
  const single = items.length === 1 ? items[0]! : null;
  const start: Rect = single ? { x: single.x, y: single.y, w: single.w, h: single.h } : boundsOf(items, lookup)!;
  const rotation = single?.rotation ?? 0;
  const targets = snapTargets(new Set(items.map((el) => el.id)));
  const grab = toBoard(e.clientX, e.clientY);
  // Grabbing a handle slightly off-centre must not make the edge jump.
  const box0 = { cx: start.x + start.w / 2, cy: start.y + start.h / 2 };
  const rad = (rotation * Math.PI) / 180;
  const hx = ((handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0) * start.w) / 2;
  const hy = ((handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0) * start.h) / 2;
  const corner = {
    x: box0.cx + hx * Math.cos(rad) - hy * Math.sin(rad),
    y: box0.cy + hx * Math.sin(rad) + hy * Math.cos(rad),
  };
  const offset = { x: grab.x - corner.x, y: grab.y - corner.y };

  return {
    move(ev) {
      if (!items.length) return;
      const raw = toBoard(ev.clientX, ev.clientY);
      const p = { x: raw.x - offset.x, y: raw.y - offset.y };
      const { canvas } = useEditor.getState().board!;
      const free = ev.ctrlKey || ev.metaKey;
      const keepRatio = ev.shiftKey || (single !== null && locksRatio(single));
      const sideways = handle.includes('e') || handle.includes('w');
      const upright = handle.includes('n') || handle.includes('s');
      const snapped: { x?: number; y?: number } = {};
      if (!free && !rotation) {
        const tolerance = 6 / useViewport.getState().zoom;
        if (canvas.snapToGrid) {
          p.x = snap(p.x, canvas.gridSize);
          p.y = snap(p.y, canvas.gridSize);
        } else if (canvas.smartGuides) {
          const x = sideways ? snapEdge(p.x, 'x', targets, tolerance) : p.x;
          const y = upright && !keepRatio ? snapEdge(p.y, 'y', targets, tolerance) : p.y;
          if (x !== p.x) snapped.x = x;
          if (y !== p.y) snapped.y = y;
          p.x = x;
          p.y = y;
        }
      }
      const min = single ? minSize(single) : { w: 16, h: 16 };
      const box = resizeRect(start, rotation, handle, p, min, { keepRatio, fromCenter: ev.altKey });
      let guides: Guide[] = [];
      if (snapped.x !== undefined || snapped.y !== undefined) guides = edgeGuides(box, targets, snapped);
      const preview = single
        ? { [single.id]: applyBox(single, box) }
        : Object.fromEntries(items.map((el) => [el.id, scaleElement(el, start, box)]));
      // Heights measured from content arrive separately; keep the latest one instead of flickering.
      const previous = single && useInteraction.getState().preview[single.id];
      if (single && previous && ['text', 'checklist', 'table', 'code'].includes(single.type)) {
        preview[single.id] = { ...preview[single.id]!, h: previous.h } as BoardElement;
      }
      useInteraction.setState({ mode: 'resize', preview, guides });
    },
    end: commitPreview,
    cancel: resetInteraction,
  };
}

export function rotateSession(e: PointerEvent): Session {
  const items = editable();
  const only = items.length === 1 ? items[0]! : null;
  const pivot = center(only ?? boundsOf(items, lookup)!);
  const angleAt = (ev: PointerEvent) => {
    const p = toBoard(ev.clientX, ev.clientY);
    return (Math.atan2(p.y - pivot.y, p.x - pivot.x) * 180) / Math.PI;
  };
  const from = angleAt(e);
  const base = only?.rotation ?? 0;
  return {
    move(ev) {
      let next = base + angleAt(ev) - from;
      if (ev.shiftKey) next = snap(next, 15);
      else if (Math.abs(normalizeAngle(next - snap(next, 90))) < 3) next = snap(next, 90);
      useInteraction.setState({
        mode: 'rotate',
        preview: Object.fromEntries(items.map((el) => [el.id, rotateAround(el, pivot, next - base)])),
      });
    },
    end: commitPreview,
    cancel: resetInteraction,
  };
}
