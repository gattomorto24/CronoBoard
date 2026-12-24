import { intersects, rotatedBounds } from '@/lib/geometry';
import { snap } from '@/lib/math';
import { cloneElements } from '@/storage/clone';
import { change, lookup, nextZ, useEditor, withGroups } from '@/stores/editor';
import { resetInteraction, useInteraction } from '@/stores/interaction';
import { toBoard, useViewport, visibleRect } from '@/stores/viewport';
import type { BoardElement, Id, Rect } from '@/types/model';
import { boundsOf } from '../logic/bounds';
import { snapMove } from '../logic/snapping';
import { translate } from '../logic/transform';
import { createEdgePan } from './edgePan';
import { DRAG_THRESHOLD, type Session } from './session';

/** Boxes worth aligning to: visible, not moving, not lines. */
export function snapTargets(exclude: Set<Id>): Rect[] {
  const { elements, order } = useEditor.getState();
  const area = visibleRect(80);
  return order.flatMap((id) => {
    const el = elements[id]!;
    if (exclude.has(id) || el.type === 'connector' || el.type === 'drawing') return [];
    const b = rotatedBounds(el, el.rotation);
    return intersects(b, area) ? [b] : [];
  });
}

export function moveSession(e: PointerEvent, onClick: (e: PointerEvent) => void): Session {
  const origin = toBoard(e.clientX, e.clientY);
  const press = { x: e.clientX, y: e.clientY };
  let moving: BoardElement[] = [];
  let start: Rect | null = null;
  let targets: Rect[] = [];
  let dragging = false;
  let duplicated = false;
  let last = e;

  const begin = (ev: PointerEvent) => {
    const { selection, elements } = useEditor.getState();
    moving = withGroups(selection).flatMap((id) => (elements[id]!.locked ? [] : [elements[id]!]));
    if (!moving.length) return false;
    if (ev.altKey) {
      const boardId = useEditor.getState().board!.id;
      const z = nextZ();
      moving = cloneElements(moving, boardId).map((el, i) => ({ ...el, z: z + i }));
      duplicated = true;
    }
    start = boundsOf(moving, lookup);
    targets = snapTargets(new Set(moving.map((el) => el.id)));
    dragging = true;
    return true;
  };

  const apply = (ev: PointerEvent) => {
    if (!start) return;
    const p = toBoard(ev.clientX, ev.clientY);
    let dx = p.x - origin.x;
    let dy = p.y - origin.y;
    if (ev.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const { canvas } = useEditor.getState().board!;
    const free = ev.ctrlKey || ev.metaKey;
    let guides: ReturnType<typeof snapMove>['guides'] = [];
    if (!free && canvas.snapToGrid) {
      dx = snap(start.x + dx, canvas.gridSize) - start.x;
      dy = snap(start.y + dy, canvas.gridSize) - start.y;
    } else if (!free && canvas.smartGuides) {
      const result = snapMove({ ...start, x: start.x + dx, y: start.y + dy }, targets, 6 / useViewport.getState().zoom);
      if (!(ev.shiftKey && dx === 0)) dx += result.dx;
      if (!(ev.shiftKey && dy === 0)) dy += result.dy;
      guides = result.guides;
    }
    useInteraction.setState({
      mode: 'move',
      guides,
      preview: Object.fromEntries(moving.map((el) => [el.id, translate(el, dx, dy)])),
    });
  };

  const edge = createEdgePan(() => apply(last));

  return {
    move(ev) {
      last = ev;
      if (!dragging) {
        if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < DRAG_THRESHOLD) return;
        if (!begin(ev)) return;
      }
      apply(ev);
      edge.update(ev);
    },
    end(ev) {
      edge.stop();
      if (!dragging) return onClick(ev);
      const { preview } = useInteraction.getState();
      const moved = moving.flatMap((el) => preview[el.id] ?? []);
      change(moved, duplicated ? { select: moved.map((el) => el.id) } : {});
      resetInteraction();
    },
    cancel() {
      edge.stop();
      resetInteraction();
    },
  };
}
