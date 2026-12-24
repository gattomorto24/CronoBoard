import { ImageOff } from 'lucide-react';
import { useAssetUrl } from '@/hooks/useAssetUrl';
import { t } from '@/lib/i18n';
import type { ImageElement } from '@/types/model';

export function ImageView({ el }: { el: ImageElement }) {
  const url = useAssetUrl(el.assetId);
  const { crop } = el;
  return (
    <div
      className="relative size-full overflow-hidden"
      style={{
        borderRadius: el.radius,
        boxShadow: el.shadow ? '0 1px 2px rgb(23 23 40 / .06), 0 12px 28px -10px rgb(23 23 40 / .28)' : undefined,
        background: url ? undefined : 'var(--c-surface-2)',
      }}
    >
      {url && (
        <img
          src={url}
          alt={el.alt}
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute max-w-none"
          style={{
            width: `${100 / crop.w}%`,
            height: `${100 / crop.h}%`,
            left: `${(-crop.x / crop.w) * 100}%`,
            top: `${(-crop.y / crop.h) * 100}%`,
          }}
        />
      )}
      {url === null && (
        <div className="grid size-full place-content-center justify-items-center gap-1.5 text-label text-ink-2">
          <ImageOff size={20} strokeWidth={1.6} aria-hidden />
          {t('Image unavailable')}
        </div>
      )}
    </div>
  );
}
