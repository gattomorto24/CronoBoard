import { CONTENT_COLORS, type ResolvedTheme } from '@/design-system/tokens';
import { elementBounds, touchesArea } from '@/features/canvas/logic/bounds';
import type { ElementLookup } from '@/features/connectors/route';
import { isPdf } from '@/features/elements/defaults';
import { inflate, unionRects } from '@/lib/geometry';
import { isHighlighterReady, loadHighlighter } from '@/services/highlight';
import { db } from '@/storage/db';
import type { BoardElement, CanvasConfig, Rect } from '@/types/model';
import { drawPrims, type Drawable } from './canvasBackend';
import { elementPrims } from './elements';
import { collectFonts, loadFonts, toDataUrl } from './fonts';
import type { Prim } from './prims';

export const lookupIn = (elements: BoardElement[]): ElementLookup => {
  const map = new Map(elements.map((el) => [el.id, el]));
  return (id) => map.get(id);
};

export interface SceneOptions {
  theme: ResolvedTheme;
  area: Rect;
  grid?: CanvasConfig | null;
}

export function buildScene(elements: BoardElement[], lookup: ElementLookup, { theme, area, grid }: SceneOptions): Prim[] {
  const reach = inflate(area, 40);
  const visible = elements.filter((el) => touchesArea(el, reach, lookup)).sort((a, b) => a.z - b.z);
  const prims: Prim[] = [];
  if (grid && grid.grid !== 'blank') prims.push({ k: 'grid', type: grid.grid, size: grid.gridSize, color: CONTENT_COLORS[theme].grid, area });
  for (const el of visible) prims.push(elementPrims(el, lookup, theme));
  return prims;
}

/** Bounds of the drawn content, with room for shadows and strokes. */
export function contentArea(elements: BoardElement[], lookup: ElementLookup, margin = 40): Rect | null {
  const bounds = unionRects(elements.map((el) => elementBounds(el, lookup)));
  return bounds && inflate(bounds, margin);
}

/** Fonts and grammars every kind of output needs. */
export async function prepareText(elements: BoardElement[]): Promise<void> {
  await Promise.all([
    loadFonts(collectFonts(elements)),
    !isHighlighterReady() && elements.some((el) => el.type === 'code') ? loadHighlighter().catch(() => undefined) : null,
  ]);
}

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('unreadable-image'));
    img.src = url;
  });

async function pdfPage(assetId: string, page: number, width: number): Promise<HTMLCanvasElement> {
  const { renderPdfPage } = await import('@/services/pdf');
  return renderPdfPage(assetId, page, width);
}

export interface ImageSet {
  images: Map<string, Drawable>;
  release: () => void;
}

/** Decoded pictures for canvas output. A missing file leaves a gap instead of failing the export. */
export async function loadDrawables(elements: BoardElement[], scale: number): Promise<ImageSet> {
  const images = new Map<string, Drawable>();
  const urls: string[] = [];
  const jobs = new Map<string, () => Promise<void>>();
  for (const el of elements) {
    if (el.type === 'image') {
      jobs.set(`asset:${el.assetId}`, async () => {
        const asset = await db.assets.get(el.assetId);
        if (!asset) return;
        const url = URL.createObjectURL(asset.blob);
        urls.push(url);
        images.set(`asset:${el.assetId}`, await loadImage(url));
      });
    } else if (el.type === 'file' && isPdf(el)) {
      jobs.set(`pdf:${el.id}`, async () => void images.set(`pdf:${el.id}`, await pdfPage(el.assetId, el.page, el.w * scale)));
    }
  }
  await Promise.all([...jobs.values()].map((job) => job().catch((e: unknown) => console.warn('Skipped a picture', e))));
  return { images, release: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}

/** Pictures as data URLs, for self-contained SVG files. */
export async function loadDataUrls(elements: BoardElement[], scale: number): Promise<Map<string, string>> {
  const images = new Map<string, string>();
  await Promise.all(
    elements.map(async (el) => {
      if (el.type === 'image' && !images.has(`asset:${el.assetId}`)) {
        const asset = await db.assets.get(el.assetId);
        if (asset) images.set(`asset:${el.assetId}`, await toDataUrl(asset.blob));
      } else if (el.type === 'file' && isPdf(el)) {
        const page = await pdfPage(el.assetId, el.page, el.w * Math.max(2, scale)).catch(() => null);
        if (page) images.set(`pdf:${el.id}`, page.toDataURL('image/png'));
      }
    }),
  );
  return images;
}

export interface PaintOptions extends SceneOptions {
  /** Output pixels per board unit. */
  scale: number;
  background: string | null;
  images: ReadonlyMap<string, Drawable>;
}

export function paintScene(elements: BoardElement[], lookup: ElementLookup, o: PaintOptions): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(o.area.w * o.scale));
  canvas.height = Math.max(1, Math.round(o.area.h * o.scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-unavailable');
  if (o.background) {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.setTransform(o.scale, 0, 0, o.scale, -o.area.x * o.scale, -o.area.y * o.scale);
  drawPrims(ctx, buildScene(elements, lookup, o), o.images);
  return canvas;
}

export const canvasBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas-too-large'))), type, quality),
  );
