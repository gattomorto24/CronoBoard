import { rectFromPoints } from '@/lib/geometry';
import { snap } from '@/lib/math';
import { createElement, hasIntrinsicHeight, minSize, tableCell } from '@/features/elements/defaults';
import { useTableFocus } from '@/features/elements/tableFocus';
import { entering } from '@/features/elements/ElementView';
import { change, nextZ, startEditing, useEditor } from '@/stores/editor';
import { resetInteraction, useInteraction } from '@/stores/interaction';
import { setTool, useTools, type Tool } from '@/stores/tools';
import { toBoard } from '@/stores/viewport';
import type { BoardElement, Point, Rect } from '@/types/model';
import { DRAG_THRESHOLD, type Session } from './session';

export type CreateTool = Extract<Tool, 'sticky' | 'text' | 'shape' | 'checklist' | 'table' | 'code'>;

export const isCreateTool = (tool: Tool): tool is CreateTool =>
  ['sticky', 'text', 'shape', 'checklist', 'table', 'code'].includes(tool);

function build(tool: CreateTool): BoardElement {
  const boardId = useEditor.getState().board!.id;
  const { stickyColor, shape } = useTools.getState();
  switch (tool) {
    case 'sticky':
      return createElement('sticky', boardId, { color: stickyColor });
    case 'shape': {
      const square = shape === 'circle' || shape === 'diamond';
      const plain = shape === 'triangle' || shape === 'diamond' || shape === 'hexagon';
      return createElement('shape', boardId, {
        shape,
        ...(square ? { w: 136, h: 136 } : {}),
        ...(shape === 'triangle' ? { w: 152, h: 132 } : {}),
        ...(plain ? { radius: 6 } : {}),
      });
    }
    case 'table':
      return createElement('table', boardId, {
        rows: Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => tableCell())),
      });
    default:
      return createElement(tool, boardId);
  }
}

/** Adds one element, centred on `at` or filling `box`, and opens it for typing. */
export function placeElement(tool: CreateTool, at: Point, box?: Rect): BoardElement {
  const el = build(tool);
  const { canvas } = useEditor.getState().board!;
  if (box) {
    const min = minSize(el);
    el.x = box.x;
    el.y = box.y;
    el.w = Math.max(min.w, box.w);
    if (!hasIntrinsicHeight(el)) el.h = Math.max(min.h, box.h);
    if (el.type === 'table') el.columns = el.columns.map(() => el.w / 3);
  } else if (tool === 'text') {
    // Text starts where you click, like a caret would.
    el.x = at.x;
    el.y = at.y - el.h / 2;
  } else {
    el.x = at.x - el.w / 2;
    el.y = at.y - el.h / 2;
  }
  if (canvas.snapToGrid) {
    el.x = snap(el.x, canvas.gridSize);
    el.y = snap(el.y, canvas.gridSize);
  }
  el.z = nextZ();
  entering.add(el.id);
  change([el], { select: [el.id] });
  if (tool === 'table') useTableFocus.setState({ id: el.id, row: 0, col: 0 });
  if (tool !== 'shape') startEditing(el.id);
  if (!useTools.getState().sticky) setTool('select');
  return el;
}

export function createSession(e: PointerEvent, tool: CreateTool): Session {
  const origin = toBoard(e.clientX, e.clientY);
  let dragging = false;
  const boxAt = (ev: PointerEvent): Rect => {
    const p = toBoard(ev.clientX, ev.clientY);
    const { canvas } = useEditor.getState().board!;
    if (canvas.snapToGrid) {
      p.x = snap(p.x, canvas.gridSize);
      p.y = snap(p.y, canvas.gridSize);
    }
    if (ev.shiftKey || (tool === 'shape' && useTools.getState().shape === 'circle')) {
      const side = Math.max(Math.abs(p.x - origin.x), Math.abs(p.y - origin.y));
      p.x = origin.x + side * (Math.sign(p.x - origin.x) || 1);
      p.y = origin.y + side * (Math.sign(p.y - origin.y) || 1);
    }
    return rectFromPoints(origin, p);
  };
  return {
    move(ev) {
      if (!dragging && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
      dragging = true;
      useInteraction.setState({ mode: 'create', draft: boxAt(ev) });
    },
    end(ev) {
      const box = dragging ? boxAt(ev) : null;
      resetInteraction();
      placeElement(tool, origin, box && box.w > 12 && box.h > 12 ? box : undefined);
    },
    cancel: resetInteraction,
  };
}
