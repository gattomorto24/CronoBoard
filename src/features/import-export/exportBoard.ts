import { CONTENT_COLORS, type ResolvedTheme } from '@/design-system/tokens';
import type { ElementLookup } from '@/features/connectors/route';
import type { BoardElement, CanvasConfig, Rect } from '@/types/model';
import { imagePdf } from './pdf';
import { collectFonts, embeddedFontCss } from './scene/fonts';
import { buildScene, canvasBlob, contentArea, loadDataUrls, loadDrawables, paintScene, prepareText } from './scene/scene';
import { toSvg } from './scene/svgBackend';

export type PictureFormat = 'png' | 'jpeg' | 'svg' | 'pdf';

export interface PictureOptions {
  format: PictureFormat;
  theme: ResolvedTheme;
  /** Output pixels per board unit. */
  scale: number;
  background: boolean;
  grid: CanvasConfig | null;
  title: string;
  /** Exact area to export; content bounds when omitted. */
  area?: Rect | null;
}

const MAX_SIDE = 16_000;
const MAX_PIXELS = 100_000_000;

/** Browsers silently fail on huge canvases, so the scale is capped to what they can hold. */
export function safeScale(area: Rect, wanted: number): number {
  return Math.min(wanted, MAX_SIDE / Math.max(area.w, area.h), Math.sqrt(MAX_PIXELS / (area.w * area.h)));
}

export const pictureArea = (elements: BoardElement[], lookup: ElementLookup, area?: Rect | null): Rect | null =>
  area ?? contentArea(elements, lookup);

export async function exportPicture(elements: BoardElement[], lookup: ElementLookup, o: PictureOptions): Promise<Blob> {
  const area = pictureArea(elements, lookup, o.area);
  if (!area) throw new Error('nothing-to-export');
  await prepareText(elements);
  // JPEG and PDF have no transparency.
  const background = o.background || o.format === 'jpeg' || o.format === 'pdf' ? CONTENT_COLORS[o.theme].canvas : null;

  if (o.format === 'svg') {
    const [fontCss, images] = await Promise.all([embeddedFontCss(collectFonts(elements)), loadDataUrls(elements, o.scale)]);
    const svg = toSvg(buildScene(elements, lookup, { theme: o.theme, area, grid: o.grid }), { area, scale: o.scale, background, fontCss, title: o.title, images });
    return new Blob([svg], { type: 'image/svg+xml' });
  }

  const scale = safeScale(area, o.scale);
  const { images, release } = await loadDrawables(elements, scale);
  try {
    const canvas = paintScene(elements, lookup, { theme: o.theme, area, grid: o.grid, scale, background, images });
    if (o.format === 'png') return await canvasBlob(canvas, 'image/png');
    const jpeg = await canvasBlob(canvas, 'image/jpeg', 0.93);
    if (o.format === 'jpeg') return jpeg;
    // 1 board unit is 1 CSS pixel, i.e. 0.75 points.
    return imagePdf(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height, area.w * 0.75, area.h * 0.75, o.title);
  } finally {
    release();
  }
}
