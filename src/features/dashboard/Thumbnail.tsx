import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { cssColor } from '@/design-system/tokens';
import { db } from '@/storage/db';
import { usePreferences } from '@/stores/preferences';
import type { Board } from '@/types/model';

/** The stored picture of a board. Redraws by itself when the board is saved. */
export function Thumbnail({ board, className = '' }: { board: Board; className?: string }) {
  const theme = usePreferences((s) => s.resolvedTheme);
  const row = useLiveQuery(() => db.thumbnails.get(board.id), [board.id]);
  const blob = row?.[theme];
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return setUrl(null);
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return (
    <span
      className={`relative block overflow-hidden bg-canvas ${className}`}
      style={url ? undefined : { backgroundImage: 'radial-gradient(circle, var(--c-grid) 1px, transparent 1.4px)', backgroundSize: '16px 16px', backgroundPosition: '8px 8px' }}
      aria-hidden
    >
      {url ? (
        <img src={url} alt="" draggable={false} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <span className="absolute inset-0 grid place-items-center">
          <span className="size-3 rounded-full" style={{ background: cssColor(board.color) }} />
        </span>
      )}
    </span>
  );
}
