import { getStroke } from 'perfect-freehand';
import { resolveColor } from '@/design-system/tokens';
import { outlinePath, strokeOptions } from '@/features/drawing/stroke';
import { createElement } from '@/features/elements/defaults';
import { boundsOfPoints, center, distanceToPolyline, inflate, intersects, rotatePoint } from '@/lib/geometry';
import { change, nextZ, useEditor } from '@/stores/editor';
import { resetInteraction, useInteraction } from '@/stores/interaction';
import { usePreferences } from '@/stores/preferences';
import { useTools } from '@/stores/tools';
import { toBoard, useViewport } from '@/stores/viewport';
import type { Brush, DrawingElement, Point, Stroke } from '@/types/model';
import type { Session } from './session';

/** Canvas that shows the stroke in progress. Bypasses React entirely to keep latency low. */
let ink: HTMLCanvasElement | null = null;
export const registerInkCanvas = (canvas: HTMLCanvasElement | null) => {
  ink = canvas;
};

function clearInk() {
  ink?.getContext('2d')?.clearRect(0, 0, ink.width, ink.height);
}

function paintInk(stroke: Stroke) {
  const ctx = ink?.getContext('2d');
  if (!ctx || !ink) return;
  const { x, y, zoom, width } = useViewport.getState();
  const ratio = ink.width / Math.max(1, width);
  clearInk();
  ctx.save();
  ctx.setTransform(ratio * zoom, 0, 0, ratio * zoom, x * ratio, y * ratio);
  ctx.globalAlpha = stroke.opacity;
  ctx.fillStyle = resolveColor(stroke.color, usePreferences.getState().resolvedTheme);
  ctx.fill(new Path2D(outlinePath(getStroke(stroke.points, strokeOptions(stroke.brush, stroke.size, false)))));
  ctx.restore();
}

const strokeBounds = (strokes: Stroke[]) =>
  boundsOfPoints(
    strokes.flatMap((s) =>
      s.points.flatMap(([x, y]) => [
        { x: x - s.size / 2, y: y - s.size / 2 },
        { x: x + s.size / 2, y: y + s.size / 2 },
      ]),
    ),
  )!;

const shift = (s: Stroke, dx: number, dy: number): Stroke => ({
  ...s,
  points: s.points.map(([x, y, p]) => [Math.round((x + dx) * 100) / 100, Math.round((y + dy) * 100) / 100, p]),
});

/** Wraps board-space strokes in the tightest possible element. */
export function drawingFrom(strokes: Stroke[], base: DrawingElement): DrawingElement {
  const b = strokeBounds(strokes);
  const w = Math.max(1, b.w);
  const h = Math.max(1, b.h);
  return { ...base, x: b.x, y: b.y, w, h, naturalW: w, naturalH: h, strokes: strokes.map((s) => shift(s, -b.x, -b.y)) };
}

/** Handwriting arrives as many quick strokes; keep neighbours in one element, like a word on paper. */
const recent = { id: '', at: 0 };
const JOIN_WITHIN = 1400;

function joinable(stroke: Stroke): DrawingElement | null {
  const { elements } = useEditor.getState();
  const el = elements[recent.id];
  if (!el || el.type !== 'drawing' || el.locked || el.groupId || performance.now() - recent.at > JOIN_WITHIN) return null;
  if (el.w !== el.naturalW || el.rotation || el.strokes.length > 40 || el.strokes[0]?.brush !== stroke.brush) return null;
  return intersects(inflate(el, 48), strokeBounds([stroke])) ? el : null;
}

export function drawSession(e: PointerEvent, brush: Brush): Session {
  const { color, size, opacity } = useTools.getState().brushes[brush];
  const zoom = useViewport.getState().zoom;
  const points: Stroke['points'] = [];
  const pen = e.pointerType === 'pen';
  const add = (ev: PointerEvent) => {
    const p = toBoard(ev.clientX, ev.clientY);
    const last = points.at(-1);
    if (last && Math.hypot(p.x - last[0], p.y - last[1]) < 0.7 / zoom) return;
    // A mouse has no pressure: vary the width gently with speed instead.
    let pressure = ev.pressure;
    if (!pen && last) {
      const speed = Math.hypot(p.x - last[0], p.y - last[1]) * zoom;
      pressure = last[2] + (Math.max(0.28, 0.62 - speed / 90) - last[2]) * 0.25;
    } else if (!pen) pressure = 0.5;
    points.push([p.x, p.y, Math.round(pressure * 1000) / 1000]);
  };
  const stroke = (): Stroke => ({ brush, color, size, opacity, points });
  add(e);
  useInteraction.setState({ mode: 'draw' });
  paintInk(stroke());
  let frame = 0;
  return {
    immediate: true,
    move(ev) {
      const events = ev.getCoalescedEvents?.() ?? [];
      (events.length ? events : [ev]).forEach(add);
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        paintInk(stroke());
      });
    },
    end() {
      cancelAnimationFrame(frame);
      const s = stroke();
      const join = joinable(s);
      const board = useEditor.getState().board!;
      const next = join
        ? drawingFrom([...join.strokes.map((x) => shift(x, join.x, join.y)), s], join)
        : drawingFrom([s], createElement('drawing', board.id, { z: nextZ() }));
      change([next], { select: [] });
      recent.id = next.id;
      recent.at = performance.now();
      resetInteraction();
      // Clear after the element had a chance to paint, so the stroke never blinks.
      requestAnimationFrame(() => requestAnimationFrame(() => useInteraction.getState().mode !== 'draw' && clearInk()));
    },
    cancel() {
      cancelAnimationFrame(frame);
      clearInk();
      resetInteraction();
    },
  };
}

function toLocal(el: DrawingElement, p: Point): Point {
  const q = rotatePoint(p, center(el), -el.rotation);
  return { x: ((q.x - el.x) / el.w) * el.naturalW, y: ((q.y - el.y) / el.h) * el.naturalH };
}

/** Removes whole strokes the eraser touches. */
export function eraseSession(e: PointerEvent): Session {
  const touched = new Map<string, DrawingElement>();
  const erase = (ev: PointerEvent) => {
    const p = toBoard(ev.clientX, ev.clientY);
    const reach = 8 / useViewport.getState().zoom;
    const { elements, order } = useEditor.getState();
    let changed = false;
    for (const id of order) {
      const stored = elements[id]!;
      if (stored.type !== 'drawing' || stored.locked) continue;
      const el = touched.get(id) ?? stored;
      if (!intersects(inflate(el, reach), { ...p, w: 0, h: 0 }) && !el.rotation) continue;
      const local = toLocal(el, p);
      const strokes = el.strokes.filter(
        (s) => distanceToPolyline(local, s.points.map(([x, y]) => ({ x, y }))) > s.size / 2 + reach,
      );
      if (strokes.length === el.strokes.length) continue;
      touched.set(id, { ...el, strokes });
      changed = true;
    }
    if (changed) useInteraction.setState({ preview: Object.fromEntries(touched) });
  };
  useInteraction.setState({ mode: 'erase' });
  erase(e);
  return {
    immediate: true,
    move(ev) {
      const events = ev.getCoalescedEvents?.() ?? [];
      (events.length ? events : [ev]).forEach(erase);
    },
    end() {
      const all = [...touched.values()];
      const kept = all
        .filter((el) => el.strokes.length)
        .map((el) =>
          el.w === el.naturalW && el.h === el.naturalH && !el.rotation
            ? drawingFrom(el.strokes.map((s) => shift(s, el.x, el.y)), el)
            : el,
        );
      change(kept, { remove: all.filter((el) => !el.strokes.length).map((el) => el.id) });
      resetInteraction();
    },
    cancel: resetInteraction,
  };
}
