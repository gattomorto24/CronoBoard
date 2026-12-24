import { useEffect, useState } from 'react';
import { assetUrl, cachedAssetUrl } from '@/storage/assets';
import type { Id } from '@/types/model';

/** `undefined` while loading, `null` when the file is missing. */
export function useAssetUrl(id: Id): string | null | undefined {
  const [state, setState] = useState<{ id: Id; url: string | null } | null>(null);
  const cached = cachedAssetUrl(id);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    assetUrl(id).then(
      (url) => alive && setState({ id, url }),
      () => alive && setState({ id, url: null }),
    );
    return () => {
      alive = false;
    };
  }, [id, cached]);
  return cached ?? (state?.id === id ? state.url : undefined);
}
