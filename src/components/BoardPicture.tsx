import { useEffect, useState } from 'react';
import { usePreferences } from '@/stores/preferences';
import type { BoardElement } from '@/types/model';

/** Drawings are kept per set of elements and theme, so scrolling back is instant. */
const cache = new WeakMap<BoardElement[], Record<string, string>>();

interface Props {
  elements: BoardElement[];
  className?: string;
  /** Pixels to draw, for places larger than a card. */
  width?: number;
}

/** A live rendering of real board content: template previews and stored versions use it. */
export function BoardPicture({ elements, className = '', width = 640 }: Props) {
  const theme = usePreferences((s) => s.resolvedTheme);
  const key = `${theme}${width}`;
  const [url, setUrl] = useState<string | null>(() => cache.get(elements)?.[key] ?? null);
  useEffect(() => {
    const known = cache.get(elements)?.[key];
    if (known) return setUrl(known);
    let alive = true;
    void import('@/features/boards/thumbnails')
      .then(({ renderPreview }) => renderPreview(elements, [theme], width))
      .then(([blob]) => {
        if (!blob) return;
        const next = URL.createObjectURL(blob);
        cache.set(elements, { ...cache.get(elements), [key]: next });
        if (alive) setUrl(next);
      })
      .catch((e: unknown) => console.warn('Preview failed', e));
    return () => {
      alive = false;
    };
  }, [elements, theme, width, key]);
  return (
    <span className={`block aspect-[16/10] overflow-hidden bg-canvas ${className}`} aria-hidden>
      {url && <img src={url} alt="" draggable={false} className="size-full object-cover" />}
    </span>
  );
}
