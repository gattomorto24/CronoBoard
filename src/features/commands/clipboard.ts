import { createElement } from '@/features/elements/defaults';
import { elementText } from '@/features/elements/describe';
import { gridToCells, parseTabular } from '@/features/elements/tableOps';
import { plainDoc } from '@/features/text/doc';
import { t } from '@/lib/i18n';
import { addFiles } from '@/services/importFiles';
import { cloneElements } from '@/storage/clone';
import { safeHref } from '@/storage/schema/richtext';
import { sanitizeElement } from '@/storage/schema/validate';
import { change, lookup, nextZ, selectedElements, useEditor, withGroups } from '@/stores/editor';
import { toast } from '@/stores/ui';
import { containsPoint } from '@/lib/geometry';
import { visibleRect } from '@/stores/viewport';
import type { BoardElement, Point } from '@/types/model';
import { boundsOf } from '../canvas/logic/bounds';
import { translate } from '../canvas/logic/transform';
import { deleteElements } from './actions';

const MIME = 'application/x-cronoboard+json';

/** Same-tab copy, used by menu commands that cannot touch the system clipboard synchronously. */
let memory: { json: string; text: string } | null = null;
let pasteCount = 0;

/** Where the pointer last was on the board; pasted content lands there. */
export const pointer: { at: Point | null } = { at: null };

function serialize(): { json: string; text: string } | null {
  const { elements, selection } = useEditor.getState();
  const items = withGroups(selection).flatMap((id) => elements[id] ?? []);
  if (!items.length) return null;
  return {
    json: JSON.stringify({ app: 'cronoboard', elements: items }),
    text: items.map(elementText).filter(Boolean).join('\n\n'),
  };
}

export function copySelection(event?: ClipboardEvent): boolean {
  const data = serialize();
  if (!data) return false;
  memory = data;
  pasteCount = 0;
  if (event?.clipboardData) {
    event.preventDefault();
    event.clipboardData.setData(MIME, data.json);
    event.clipboardData.setData('text/plain', data.text);
  } else {
    // From a menu: other apps get the text, CronoBoard keeps the full elements.
    navigator.clipboard?.writeText(data.text || ' ').catch(() => undefined);
  }
  return true;
}

export function cutSelection(event?: ClipboardEvent): void {
  if (copySelection(event)) deleteElements(selectedElements().map((el) => el.id));
}

function pasteElements(json: string, at: Point | null): boolean {
  const board = useEditor.getState().board!;
  let raw: unknown[];
  try {
    const parsed = JSON.parse(json) as { app?: string; elements?: unknown[] };
    if (parsed.app !== 'cronoboard' || !Array.isArray(parsed.elements)) return false;
    raw = parsed.elements;
  } catch {
    return false;
  }
  const items = cloneElements(raw.map((e) => sanitizeElement(e, board.id)).filter((e) => e !== null), board.id);
  if (!items.length) return false;
  const find = (id: string) => items.find((el) => el.id === id) ?? lookup(id);
  const b = boundsOf(items, find)!;
  const area = visibleRect();
  const middle = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  let dx: number;
  let dy: number;
  if (at) {
    dx = at.x - middle.x;
    dy = at.y - middle.y;
  } else if (containsPoint(area, middle)) {
    // Repeated pastes cascade instead of stacking exactly on top of each other.
    pasteCount++;
    dx = dy = 24 * pasteCount;
  } else {
    dx = area.x + area.w / 2 - middle.x;
    dy = area.y + area.h / 2 - middle.y;
  }
  place(items.map((el) => translate(el, Math.round(dx), Math.round(dy))));
  return true;
}

function place(items: BoardElement[]): void {
  const z = nextZ();
  const sorted = [...items].sort((a, b) => a.z - b.z).map((el, i) => ({ ...el, z: z + i, locked: false }));
  change(sorted, { select: sorted.map((el) => el.id) });
}

function pasteText(text: string, at: Point): void {
  const board = useEditor.getState().board!;
  const grid = parseTabular(text);
  if (grid && grid[0]!.length > 1) {
    const columns = grid[0]!.map((_, i) => Math.min(260, Math.max(80, 24 + 8 * Math.max(...grid.map((r) => r[i]!.length)))));
    const w = columns.reduce((a, b) => a + b, 0);
    const h = grid.length * 38;
    return place([createElement('table', board.id, { rows: gridToCells(grid), columns, w, h, x: at.x - w / 2, y: at.y - h / 2 })]);
  }
  const clean = text.trim();
  const href = /^\S+$/.test(clean) ? safeHref(clean) : null;
  const content = href
    ? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: clean, marks: [{ type: 'link', attrs: { href } }] }] }] }
    : plainDoc(clean);
  const w = Math.min(480, Math.max(160, 9 * Math.max(...clean.split('\n').map((l) => l.length))));
  place([createElement('text', board.id, { content, w, x: at.x - w / 2, y: at.y - 16 })]);
}

const target = (): Point => {
  const area = visibleRect();
  return pointer.at && containsPoint(area, pointer.at) ? pointer.at : { x: area.x + area.w / 2, y: area.y + area.h / 2 };
};

export function pasteEvent(event: ClipboardEvent): void {
  const data = event.clipboardData;
  if (!data) return;
  event.preventDefault();
  const own = data.getData(MIME);
  if (own && pasteElements(own, null)) return;
  if (data.files.length) {
    void addFiles([...data.files], target());
    return;
  }
  const text = data.getData('text/plain');
  if (memory && text.trim() === memory.text.trim() && pasteElements(memory.json, null)) return;
  if (text.trim()) pasteText(text, target());
}

/** Paste from a menu, optionally at the point that was right-clicked. */
export async function pasteFromMenu(at: Point | null): Promise<void> {
  const where = at ?? target();
  try {
    const items = (await navigator.clipboard?.read?.()) ?? [];
    for (const item of items) {
      const type = item.types.find((x) => x.startsWith('image/'));
      if (type) {
        const blob = await item.getType(type);
        await addFiles([new File([blob], `${t('Pasted image')}.${type.split('/')[1]}`, { type })], where);
        return;
      }
    }
    const text = (await navigator.clipboard?.readText?.()) ?? '';
    if (memory && (text.trim() === memory.text.trim() || !text.trim())) return void pasteElements(memory.json, at);
    if (text.trim()) return pasteText(text, where);
  } catch {
    // Permission denied or unsupported: fall back to what was copied in this tab.
    if (memory) return void pasteElements(memory.json, at);
    toast('info', t('Your browser only allows pasting with the keyboard here. Press Ctrl/⌘ + V.'));
    return;
  }
  toast('info', t('There is nothing to paste.'));
}
