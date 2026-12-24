import { entering } from '@/features/elements/ElementView';
import { createId } from '@/lib/id';
import { cloneElements } from '@/storage/clone';
import { change, lookup, nextZ, select, selectedElements, startEditing, useEditor, withGroups } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { usePreferences } from '@/stores/preferences';
import { openDialog } from '@/stores/ui';
import { animateCamera, cameraAt, cameraForRect, MINIMAP, useViewport } from '@/stores/viewport';
import type { BoardElement, Id, Viewport } from '@/types/model';
import { align, distribute, reorder, type AlignMode, type OrderMode } from '../canvas/logic/arrange';
import { boundsOf } from '../canvas/logic/bounds';
import { translate } from '../canvas/logic/transform';
import { isPdf } from '../elements/defaults';

/** Editor commands. Menus, shortcuts, the palette and the inspector all call these. */

const targets = (): BoardElement[] => {
  const { elements, selection } = useEditor.getState();
  return withGroups(selection).flatMap((id) => elements[id] ?? []);
};
const unlocked = () => targets().filter((el) => !el.locked);

/** Listeners that draw a short exit animation for removed elements. */
export const removalListeners = new Set<(ids: Id[]) => void>();

export function deleteElements(ids: Id[]): void {
  const { elements } = useEditor.getState();
  const gone = new Set(ids.filter((id) => elements[id] && !elements[id].locked));
  if (!gone.size) return;
  // A connector without one of its ends has no meaning, so it goes too. Undo brings both back.
  for (const el of Object.values(elements)) {
    if (el.type !== 'connector' || gone.has(el.id)) continue;
    if ((el.from.elementId && gone.has(el.from.elementId)) || (el.to.elementId && gone.has(el.to.elementId))) gone.add(el.id);
  }
  removalListeners.forEach((listener) => listener([...gone]));
  change([], { remove: gone, select: [] });
}

export const deleteSelection = () => deleteElements(targets().map((el) => el.id));

export function duplicateSelection(): void {
  const items = targets();
  const board = useEditor.getState().board;
  if (!items.length || !board) return;
  const z = nextZ();
  const copies = cloneElements(items, board.id).map((el, i) => ({ ...translate(el, 24, 24), z: z + i, locked: false }));
  copies.forEach((el) => entering.add(el.id));
  change(copies, { select: copies.map((el) => el.id) });
}

export function groupSelection(): void {
  const items = unlocked();
  if (items.length < 2) return;
  const groupId = createId();
  change(items.map((el) => ({ ...el, groupId })), { select: items.map((el) => el.id) });
}

export function ungroupSelection(): void {
  const items = unlocked().filter((el) => el.groupId);
  change(items.map((el) => ({ ...el, groupId: null })));
}

export function toggleLock(): void {
  const items = targets();
  const locked = !items.every((el) => el.locked);
  change(items.map((el) => ({ ...el, locked })));
}

export function changeOrder(mode: OrderMode): void {
  const { elements, order } = useEditor.getState();
  change(reorder(order.map((id) => elements[id]!), new Set(targets().map((el) => el.id)), mode));
}

export const alignSelection = (mode: AlignMode) => change(align(unlocked(), mode, lookup));
export const distributeSelection = (axis: 'x' | 'y') => change(distribute(unlocked(), axis, lookup));

export function selectAll(): void {
  const { elements, order } = useEditor.getState();
  select(order.filter((id) => !elements[id]!.locked));
}

let nudgeRun = 0;
let nudgeTimer: ReturnType<typeof setTimeout> | undefined;

export function nudge(dx: number, dy: number): void {
  const items = unlocked();
  if (!items.length) return;
  // Holding an arrow key is one undo step.
  clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(() => nudgeRun++, 700);
  change(items.map((el) => translate(el, dx, dy)), { mergeKey: `nudge:${nudgeRun}:${items.map((el) => el.id).join()}` });
}

/** Enter or double-click: edit text, crop an image, open a PDF. */
export function openSelected(): void {
  const el = selectedElements()[0];
  if (!el || el.locked || selectedElements().length !== 1) return;
  if (el.type === 'image') useEditor.setState({ croppingId: el.id });
  else if (el.type === 'file') {
    if (isPdf(el)) openDialog({ kind: 'pdf', elementId: el.id });
  } else if (el.type !== 'drawing') startEditing(el.id);
}

/** Tab / Shift+Tab walks the board in reading order. */
export function cycleSelection(step: 1 | -1): void {
  const { elements, order, selection } = useEditor.getState();
  const reading = order
    .filter((id) => elements[id]!.type !== 'connector')
    .sort((a, b) => {
      const p = elements[a]!;
      const q = elements[b]!;
      return Math.abs(p.y - q.y) > 40 ? p.y - q.y : p.x - q.x;
    });
  if (!reading.length) return;
  const current = selection.length ? reading.indexOf(selection.at(-1)!) : step === 1 ? -1 : 0;
  const id = reading[(current + step + reading.length) % reading.length]!;
  select([id]);
  revealElements([id]);
  document.querySelector<HTMLElement>(`[data-element-id="${id}"]`)?.focus({ preventScroll: true });
}

/* ───────────── Camera ───────────── */

const ZOOM_STOPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export const zoomTo = (zoom: number) => animateCamera(cameraAt(zoom), 200);
export const resetZoom = () => zoomTo(1);

export function zoomStep(direction: 1 | -1): void {
  const { zoom } = useViewport.getState();
  const stops = direction === 1 ? ZOOM_STOPS : ZOOM_STOPS.toReversed();
  zoomTo(stops.find((s) => (direction === 1 ? s > zoom + 0.005 : s < zoom - 0.005)) ?? zoom);
}

/** Shows the whole board without leaving anything under the minimap. */
export function contentCamera(options: { padding?: number; maxZoom?: number } = {}): Viewport | null {
  const all = Object.values(useEditor.getState().elements);
  const bounds = boundsOf(all, lookup);
  if (!bounds) return null;
  const camera = cameraForRect(bounds, options);
  const { width, height } = useViewport.getState();
  if (!usePreferences.getState().minimapOpen || width < MINIMAP.from) return camera;
  const left = width - MINIMAP.width - 28;
  const top = height - MINIMAP.height - 80;
  const covered = all.some((el) => {
    const box = boundsOf([el], lookup);
    return !!box && (box.x + box.w) * camera.zoom + camera.x > left && (box.y + box.h) * camera.zoom + camera.y > top;
  });
  if (!covered) return camera;
  const above = cameraForRect(bounds, { ...options, padding: 48, bottom: height - top });
  const beside = cameraForRect(bounds, { ...options, padding: 48, right: width - left });
  return above.zoom >= beside.zoom ? above : beside;
}

export function fitContent(animated = true): void {
  const { width, height } = useViewport.getState();
  animateCamera(contentCamera() ?? { x: width / 2, y: height / 2, zoom: 1 }, animated ? 280 : 0);
}

export function fitSelection(): void {
  const bounds = boundsOf(targets(), lookup);
  if (bounds) animateCamera(cameraForRect(bounds, { padding: 120, maxZoom: 2 }), 280);
}

/** Moves the camera only when the elements are not comfortably visible. */
export function revealElements(ids: Id[], force = false): void {
  const { elements } = useEditor.getState();
  const bounds = boundsOf(ids.flatMap((id) => elements[id] ?? []), lookup);
  if (!bounds) return;
  const v = useViewport.getState();
  const left = bounds.x * v.zoom + v.x;
  const top = bounds.y * v.zoom + v.y;
  const inside = left > 40 && top > 40 && left + bounds.w * v.zoom < v.width - 40 && top + bounds.h * v.zoom < v.height - 100;
  if (inside && !force) return;
  animateCamera(cameraForRect(bounds, { padding: 140, maxZoom: Math.max(1, Math.min(v.zoom, 1.5)) }), 280);
}

export const isBusy = () => useInteraction.getState().mode !== 'idle';
