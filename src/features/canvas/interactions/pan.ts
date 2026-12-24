import { distance } from '@/lib/geometry';
import { setCamera, stopAnimation, useViewport, cameraAt } from '@/stores/viewport';
import { useInteraction } from '@/stores/interaction';
import type { Point } from '@/types/model';
import { DRAG_THRESHOLD, type Session } from './session';

export function panSession(e: PointerEvent, onTap?: (e: PointerEvent) => void): Session {
  stopAnimation();
  const { x, y } = useViewport.getState();
  let moved = false;
  if (!onTap) useInteraction.setState({ mode: 'pan' });
  return {
    move(ev) {
      const dx = ev.clientX - e.clientX;
      const dy = ev.clientY - e.clientY;
      if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (!moved) useInteraction.setState({ mode: 'pan' });
      moved = true;
      setCamera({ x: x + dx, y: y + dy });
    },
    end(ev) {
      useInteraction.setState({ mode: 'idle' });
      if (!moved) onTap?.(ev);
    },
    cancel() {
      useInteraction.setState({ mode: 'idle' });
    },
  };
}

/** Two fingers: pan with their midpoint, zoom with their distance. */
export function pinchTracker(a: Point, b: Point) {
  stopAnimation();
  let previous = { a, b };
  return (nextA: Point, nextB: Point) => {
    const v = useViewport.getState();
    const mid = { x: (nextA.x + nextB.x) / 2 - v.left, y: (nextA.y + nextB.y) / 2 - v.top };
    const oldMid = { x: (previous.a.x + previous.b.x) / 2 - v.left, y: (previous.a.y + previous.b.y) / 2 - v.top };
    const ratio = distance(nextA, nextB) / Math.max(1, distance(previous.a, previous.b));
    const camera = cameraAt(v.zoom * ratio, oldMid);
    setCamera({ zoom: camera.zoom, x: camera.x + mid.x - oldMid.x, y: camera.y + mid.y - oldMid.y });
    previous = { a: nextA, b: nextB };
  };
}
