import { CONTENT_COLORS, type ResolvedTheme } from '@/design-system/tokens';
import { canvasBlob, contentArea, loadDrawables, lookupIn, paintScene, prepareText } from '@/features/import-export/scene/scene';
import { db } from '@/storage/db';
import type { BoardElement, Id, Rect } from '@/types/model';

/** Shape of a preview; cards use the same ratio, so nothing gets cropped. */
export const PREVIEW_RATIO = 16 / 10;
const WIDTH = 640;
/** A lone note should look like a note, not like a poster. */
const MAX_SCALE = 1.5;

export function previewArea(elements: BoardElement[]): Rect | null {
  const content = contentArea(elements, lookupIn(elements), 36);
  if (!content) return null;
  const w = Math.max(content.w, content.h * PREVIEW_RATIO, WIDTH / MAX_SCALE);
  const h = w / PREVIEW_RATIO;
  return { x: content.x + (content.w - w) / 2, y: content.y + (content.h - h) / 2, w, h };
}

/** Pictures of the real content, one per theme. */
export async function renderPreview(elements: BoardElement[], themes: ResolvedTheme[] = ['light', 'dark'], width = WIDTH): Promise<Blob[]> {
  const area = previewArea(elements);
  if (!area) return [];
  await prepareText(elements);
  const scale = width / area.w;
  const { images, release } = await loadDrawables(elements, scale);
  try {
    const lookup = lookupIn(elements);
    return await Promise.all(
      themes.map((theme) => canvasBlob(paintScene(elements, lookup, { theme, area, scale, background: CONTENT_COLORS[theme].canvas, images }), 'image/webp', 0.9)),
    );
  } finally {
    release();
  }
}

const running = new Map<Id, Promise<void>>();

/** Redraws the preview of a board from what is stored. Failing only means keeping the old picture. */
export function refreshThumbnail(boardId: Id): Promise<void> {
  const previous = running.get(boardId) ?? Promise.resolve();
  const job = previous
    .then(async () => {
      const elements = await db.elements.where('boardId').equals(boardId).toArray();
      const [light, dark] = await renderPreview(elements);
      if (!(await db.boards.get(boardId))) return;
      if (light && dark) await db.thumbnails.put({ boardId, light, dark, updatedAt: Date.now() });
      else await db.thumbnails.delete(boardId);
    })
    .catch((error: unknown) => console.warn('Preview not updated', error))
    .finally(() => {
      if (running.get(boardId) === job) running.delete(boardId);
    });
  running.set(boardId, job);
  return job;
}
