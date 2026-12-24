import { panBy, useViewport } from '@/stores/viewport';

const EDGE = 36;
const SPEED = 14;

/** Scrolls the board while something is dragged against the edge of the window. */
export function createEdgePan(onPan: () => void) {
  let frame = 0;
  let vx = 0;
  let vy = 0;
  const tick = () => {
    if (!vx && !vy) {
      frame = 0;
      return;
    }
    panBy(vx, vy);
    onPan();
    frame = requestAnimationFrame(tick);
  };
  const pull = (pos: number, size: number) => {
    if (pos < EDGE) return ((EDGE - pos) / EDGE) * SPEED;
    if (pos > size - EDGE) return -((pos - (size - EDGE)) / EDGE) * SPEED;
    return 0;
  };
  return {
    update(e: PointerEvent) {
      const v = useViewport.getState();
      vx = pull(e.clientX - v.left, v.width);
      vy = pull(e.clientY - v.top, v.height);
      if ((vx || vy) && !frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      vx = vy = 0;
    },
  };
}
