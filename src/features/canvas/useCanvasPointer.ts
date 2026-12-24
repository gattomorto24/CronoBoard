import { useEffect, type RefObject } from 'react';
import { openSelected } from '@/features/commands/actions';
import { pointer } from '@/features/commands/clipboard';
import { useTableFocus } from '@/features/elements/tableFocus';
import { select, startEditing, stopEditing, useEditor, withGroups } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { useTools, setTool, type DrawMode } from '@/stores/tools';
import { cameraAt, panBy, setCamera, stopAnimation, toBoard, useViewport } from '@/stores/viewport';
import type { Id, Side } from '@/types/model';
import { connectSession, endpointSession } from './interactions/connect';
import { createSession, isCreateTool, placeElement } from './interactions/create';
import { drawSession, eraseSession } from './interactions/draw';
import { marqueeSession } from './interactions/marquee';
import { moveSession } from './interactions/move';
import { panSession, pinchTracker } from './interactions/pan';
import { resizeSession, rotateSession } from './interactions/resize';
import type { Session } from './interactions/session';
import type { Handle } from './logic/transform';

const DOUBLE_TAP = 360;
const EDITABLE_BY_TAP = new Set(['sticky', 'text', 'checklist', 'table', 'code']);

/** Text caret target of the double-click that opened an editor. */
export const editPoint: { at: { left: number; top: number } | null } = { at: null };

/**
 * Turns raw pointer events into sessions. There is exactly one pointer owner at a time;
 * a second finger always cancels the current gesture and starts a pinch.
 */
export function useCanvasPointer(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const node = root.current;
    if (!node) return;

    let session: Session | null = null;
    let owner = -1;
    let queued: PointerEvent | null = null;
    let frame = 0;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: ReturnType<typeof pinchTracker> | null = null;
    let lastTap = { id: '' as Id, time: 0, x: 0, y: 0 };

    const flush = () => {
      frame = 0;
      if (queued && session) session.move(queued);
      queued = null;
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      queued = null;
      session = null;
      owner = -1;
    };
    const cancel = () => {
      const s = session;
      stop();
      s?.cancel();
    };

    /** A press and release without movement. */
    const tap = (id: Id, e: PointerEvent, wasSelected: boolean) => {
      const again = lastTap.id === id && e.timeStamp - lastTap.time < DOUBLE_TAP && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24;
      lastTap = { id, time: again ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };
      const el = useEditor.getState().elements[id];
      if (!id) {
        select([]);
        if (again) placeElement('text', toBoard(e.clientX, e.clientY));
        return;
      }
      if (!el) return;
      const direct = again || (e.pointerType !== 'mouse' && wasSelected && EDITABLE_BY_TAP.has(el.type));
      if (direct) {
        if (el.locked) return;
        editPoint.at = { left: e.clientX, top: e.clientY };
        select([id]);
        openSelected();
      }
    };

    const start = (e: PointerEvent): Session | null => {
      const target = e.target as Element;
      const { tool, drawMode, penDetected } = useTools.getState();
      const { spaceDown } = useInteraction.getState();
      if (e.pointerType === 'pen' && !penDetected) useTools.setState({ penDetected: true });

      if (e.button === 1 || (e.button === 0 && (spaceDown || tool === 'hand'))) return panSession(e);
      if (e.button !== 0) return null;

      const handle = target.closest<HTMLElement>('[data-handle]');
      if (handle) {
        const { kind, dir, element } = handle.dataset;
        if (kind === 'resize') return resizeSession(e, dir as Handle);
        if (kind === 'rotate') return rotateSession(e);
        if (kind === 'port') return connectSession(e, { id: element!, side: dir as Side });
        if (kind === 'endpoint') return endpointSession(element!, dir as 'from' | 'to');
      }

      if (tool === 'pen') {
        if (e.pointerType === 'touch' && penDetected) return panSession(e);
        // The flipped end of a stylus reports button 5 / buttons 32.
        const mode: DrawMode = e.buttons & 32 ? 'eraser' : drawMode;
        return mode === 'eraser' ? eraseSession(e) : drawSession(e, mode);
      }
      if (tool === 'connector' || tool === 'line' || tool === 'arrow') return connectSession(e);
      if (isCreateTool(tool)) return createSession(e, tool);

      const id = target.closest<HTMLElement>('[data-element-id]')?.dataset['elementId'];
      const { elements, selection } = useEditor.getState();
      const el = id ? elements[id] : undefined;
      if (!el || el.locked) {
        const onClick = (ev: PointerEvent) => {
          if (el) select([el.id]);
          else tap('', ev, false);
        };
        // Fingers move the board; a mouse or pen draws a selection rectangle.
        return e.pointerType === 'touch' ? panSession(e, onClick) : marqueeSession(e, onClick);
      }
      const wasSelected = selection.includes(el.id);
      const family = withGroups([el.id]);
      if (e.shiftKey) {
        select(wasSelected ? selection.filter((x) => !family.includes(x)) : [...selection, ...family.filter((x) => !selection.includes(x))]);
        return wasSelected ? null : moveSession(e, () => undefined);
      }
      if (!wasSelected) select(family);
      return moveSession(e, (ev) => {
        // Clicking one item of a larger selection narrows it down.
        if (wasSelected && selection.length > family.length) select(family);
        tap(el.id, ev, wasSelected);
      });
    };

    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (target.closest('[data-overlay-ui]')) return;
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          cancel();
          const [a, b] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
          pinch = pinchTracker(a, b);
          return;
        }
        if (touches.size > 2) return;
      }
      if (session) return;
      const { editingId } = useEditor.getState();
      const inside = target.closest<HTMLElement>('[data-element-id]')?.dataset['elementId'];
      if (editingId) {
        if (inside === editingId) return;
        stopEditing();
      }
      if (target.closest('[data-interactive]')) {
        if (inside && !useEditor.getState().selection.includes(inside)) select(withGroups([inside]));
        return;
      }
      if (e.button === 2) {
        if (!inside) select([]);
        else if (!useEditor.getState().selection.includes(inside)) select(withGroups([inside]));
        pointer.at = toBoard(e.clientX, e.clientY);
        return;
      }
      stopAnimation();
      // Keeps keyboard shortcuts working and stops the browser from starting a text selection.
      if (e.pointerType === 'mouse' || e.button === 1) e.preventDefault();
      if (!node.contains(document.activeElement) || document.activeElement !== node) node.focus({ preventScroll: true });
      session = start(e);
      if (!session) return;
      owner = e.pointerId;
      node.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch) {
          const [a, b] = [...touches.values()];
          if (a && b) pinch(a, b);
          return;
        }
      }
      if (session && e.pointerId === owner) {
        if (session.immediate) return session.move(e);
        queued = e;
        frame ||= requestAnimationFrame(flush);
        return;
      }
      pointer.at = toBoard(e.clientX, e.clientY);
      if (e.pointerType === 'mouse' && !e.buttons) {
        const id = (e.target as Element).closest?.<HTMLElement>('[data-element-id]')?.dataset['elementId'] ?? null;
        if (useInteraction.getState().hoverId !== id) useInteraction.setState({ hoverId: id });
      }
    };

    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (pinch) {
        if (touches.size < 2) pinch = null;
        return;
      }
      if (!session || e.pointerId !== owner) return;
      if (queued) flush();
      const s = session;
      stop();
      s.end(e);
    };

    const onCancel = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
      if (e.pointerId === owner) cancel();
    };

    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('[data-overlay-ui]')) return;
      e.preventDefault();
      stopAnimation();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const v = useViewport.getState();
      if (e.ctrlKey || e.metaKey) {
        const delta = Math.max(-60, Math.min(60, e.deltaY * unit));
        setCamera(cameraAt(v.zoom * Math.exp(-delta * (Math.abs(delta) < 12 ? 0.012 : 0.006)), { x: e.clientX - v.left, y: e.clientY - v.top }));
      } else if (e.shiftKey && !e.deltaX) panBy(-e.deltaY * unit, 0);
      else panBy(-e.deltaX * unit, -e.deltaY * unit);
    };

    const onLeave = () => useInteraction.setState({ hoverId: null });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && session) {
        e.stopPropagation();
        cancel();
      }
    };
    // Safari's own pinch gesture would zoom the whole page.
    const block = (e: Event) => e.preventDefault();

    node.addEventListener('pointerdown', onDown);
    node.addEventListener('pointermove', onMove);
    node.addEventListener('pointerup', onUp);
    node.addEventListener('pointercancel', onCancel);
    node.addEventListener('pointerleave', onLeave);
    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('gesturestart', block);
    window.addEventListener('keydown', onKey, true);
    return () => {
      cancel();
      node.removeEventListener('pointerdown', onDown);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerup', onUp);
      node.removeEventListener('pointercancel', onCancel);
      node.removeEventListener('pointerleave', onLeave);
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('gesturestart', block);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [root]);
}

export function editTable(id: Id, row: number, col: number): void {
  useTableFocus.setState({ id, row, col });
  startEditing(id);
}

export const leaveTool = () => {
  if (useTools.getState().tool !== 'select') setTool('select');
};
