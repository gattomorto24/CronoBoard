import { create } from 'zustand';
import { clamp } from '@/lib/math';
import type { Point, Rect, Viewport } from '@/types/model';
import { prefersReducedMotion } from './preferences';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

/**
 * Camera. Kept apart from the document so panning never touches it: the canvas
 * subscribes and writes one CSS transform. `screen = board * zoom + (x, y)`.
 */
interface ViewportState extends Viewport {
  /** Size and position of the canvas in the window. */
  width: number;
  height: number;
  left: number;
  top: number;
  /** True while the camera is moving, so heavy work can wait. */
  moving: boolean;
}

export const useViewport = create<ViewportState>(() => ({
  x: 0,
  y: 0,
  zoom: 1,
  width: 0,
  height: 0,
  left: 0,
  top: 0,
  moving: false,
}));

let settle: ReturnType<typeof setTimeout> | undefined;
let animation = 0;

export function setCamera(next: Partial<Viewport>): void {
  clearTimeout(settle);
  settle = setTimeout(() => useViewport.setState({ moving: false }), 140);
  useViewport.setState({ ...next, moving: true });
}

export const stopAnimation = () => cancelAnimationFrame(animation);

export function animateCamera(to: Viewport, duration = 240): void {
  stopAnimation();
  if (prefersReducedMotion() || duration === 0) return setCamera(to);
  const from = useViewport.getState();
  const started = performance.now();
  const { x, y, zoom } = from;
  const step = (now: number) => {
    const p = clamp((now - started) / duration, 0, 1);
    const e = 1 - (1 - p) ** 3;
    // Zoom geometrically: equal steps look like equal steps.
    const z = zoom * (to.zoom / zoom) ** e;
    const k = to.zoom === zoom ? e : (z - zoom) / (to.zoom - zoom);
    setCamera({ x: x + (to.x - x) * k, y: y + (to.y - y) * k, zoom: z });
    if (p < 1) animation = requestAnimationFrame(step);
  };
  animation = requestAnimationFrame(step);
}

export const panBy = (dx: number, dy: number) => {
  const { x, y } = useViewport.getState();
  setCamera({ x: x + dx, y: y + dy });
};

/** Client coordinates → board coordinates. */
export function toBoard(clientX: number, clientY: number): Point {
  const v = useViewport.getState();
  return { x: (clientX - v.left - v.x) / v.zoom, y: (clientY - v.top - v.y) / v.zoom };
}

export function visibleRect(margin = 0): Rect {
  const v = useViewport.getState();
  return {
    x: (-v.x - margin) / v.zoom,
    y: (-v.y - margin) / v.zoom,
    w: (v.width + margin * 2) / v.zoom,
    h: (v.height + margin * 2) / v.zoom,
  };
}

/** Camera that zooms to `zoom` while keeping `at` (relative to the canvas) still. */
export function cameraAt(zoom: number, at?: Point): Viewport {
  const v = useViewport.getState();
  const p = at ?? { x: v.width / 2, y: v.height / 2 };
  const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const k = z / v.zoom;
  return { x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, zoom: z };
}

/** Size on screen, and the canvas width from which there is room for it. */
export const MINIMAP = { width: 176, height: 116, from: 1100 };

/** Centres a rectangle in the area left free by the top bar and the floating toolbar. */
export function cameraForRect(rect: Rect, { padding = 72, maxZoom = 1.25, bottom = 92, right = 0 } = {}): Viewport {
  const { width, height } = useViewport.getState();
  const top = 52;
  const pad = Math.min(padding, width * 0.08);
  const zoom = clamp(
    Math.min((width - pad * 2 - right) / Math.max(rect.w, 1), (height - top - bottom - pad * 0.75) / Math.max(rect.h, 1)),
    MIN_ZOOM,
    maxZoom,
  );
  return {
    zoom,
    x: (width - right) / 2 - (rect.x + rect.w / 2) * zoom,
    y: (height + top - bottom) / 2 - (rect.y + rect.h / 2) * zoom,
  };
}
