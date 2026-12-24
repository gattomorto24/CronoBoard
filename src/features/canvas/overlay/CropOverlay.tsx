import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useAssetUrl } from '@/hooks/useAssetUrl';
import { t } from '@/lib/i18n';
import { clamp } from '@/lib/math';
import { update, useEditor } from '@/stores/editor';
import { useViewport } from '@/stores/viewport';
import type { Crop, ImageElement } from '@/types/model';
import { rotatePoint } from '@/lib/geometry';

const close = () => useEditor.setState({ croppingId: null });

/** Shows the whole picture with everything outside the frame dimmed. */
function Cropper({ el }: { el: ImageElement }) {
  const url = useAssetUrl(el.assetId);
  const [crop, setCrop] = useState<Crop>(el.crop);
  const { x, y, zoom } = useViewport();

  // Size and position of the complete image if it were not cropped.
  const full = { w: el.w / el.crop.w, h: el.h / el.crop.h };
  const local = { x: -el.crop.x * full.w, y: -el.crop.y * full.h };

  const apply = () => {
    const w = full.w * crop.w;
    const h = full.h * crop.h;
    // Keep the visible part exactly where it is, also when the image is rotated.
    const before = { x: el.x + el.w / 2, y: el.y + el.h / 2 };
    const shifted = rotatePoint(
      { x: el.x + local.x + full.w * (crop.x + crop.w / 2), y: el.y + local.y + full.h * (crop.y + crop.h / 2) },
      before,
      el.rotation,
    );
    update<ImageElement>(el.id, { crop, w, h, x: shifted.x - w / 2, y: shifted.y - h / 2 });
    close();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter') apply();
      else close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const drag = (e: React.PointerEvent, sx: number, sy: number) => {
    e.preventDefault();
    e.stopPropagation();
    const from = crop;
    const origin = { x: e.clientX, y: e.clientY };
    const node = e.currentTarget as HTMLElement;
    node.setPointerCapture(e.pointerId);
    const minW = Math.min(1, 24 / full.w);
    const minH = Math.min(1, 24 / full.h);
    const move = (ev: PointerEvent) => {
      const d = rotatePoint({ x: ev.clientX - origin.x, y: ev.clientY - origin.y }, { x: 0, y: 0 }, -el.rotation);
      const dx = d.x / zoom / full.w;
      const dy = d.y / zoom / full.h;
      if (!sx && !sy) {
        setCrop({ ...from, x: clamp(from.x + dx, 0, 1 - from.w), y: clamp(from.y + dy, 0, 1 - from.h) });
        return;
      }
      const next = { ...from };
      if (sx < 0) {
        next.x = clamp(from.x + dx, 0, from.x + from.w - minW);
        next.w = from.x + from.w - next.x;
      }
      if (sx > 0) next.w = clamp(from.w + dx, minW, 1 - from.x);
      if (sy < 0) {
        next.y = clamp(from.y + dy, 0, from.y + from.h - minH);
        next.h = from.y + from.h - next.y;
      }
      if (sy > 0) next.h = clamp(from.h + dy, minH, 1 - from.y);
      setCrop(next);
    };
    const up = () => {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
  };

  const pct = (n: number) => `${n * 100}%`;
  return (
    <div className="pointer-events-auto absolute inset-0" data-overlay-ui onPointerDown={apply}>
      <div
        className="absolute"
        style={{
          width: el.w * zoom,
          height: el.h * zoom,
          transform: `translate(${el.x * zoom + x}px, ${el.y * zoom + y}px) rotate(${el.rotation}deg)`,
        }}
      >
        <div
          className="absolute touch-none"
          style={{ left: local.x * zoom, top: local.y * zoom, width: full.w * zoom, height: full.h * zoom }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {url && <img src={url} alt="" className="absolute inset-0 size-full max-w-none" draggable={false} />}
          <div className="absolute inset-0 overflow-hidden">
            <div
              className="absolute cursor-move"
              style={{
                left: pct(crop.x),
                top: pct(crop.y),
                width: pct(crop.w),
                height: pct(crop.h),
                boxShadow: '0 0 0 9999px rgb(17 17 19 / .55)',
              }}
              onPointerDown={(e) => drag(e, 0, 0)}
            >
              <svg className="absolute inset-0 size-full" aria-hidden>
                <path d="" />
                {[1, 2].map((n) => (
                  <g key={n} stroke="#fff" strokeOpacity=".45">
                    <line x1={pct(n / 3)} x2={pct(n / 3)} y1="0" y2="100%" />
                    <line y1={pct(n / 3)} y2={pct(n / 3)} x1="0" x2="100%" />
                  </g>
                ))}
              </svg>
            </div>
          </div>
          {[-1, 0, 1].flatMap((sx) =>
            [-1, 0, 1].map((sy) => {
              if (!sx && !sy) return null;
              return (
                <span
                  key={`${sx}${sy}`}
                  className="sel-handle"
                  style={{
                    left: pct(crop.x + (crop.w * (sx + 1)) / 2),
                    top: pct(crop.y + (crop.h * (sy + 1)) / 2),
                    cursor: sx && sy ? (sx === sy ? 'nwse-resize' : 'nesw-resize') : sx ? 'ew-resize' : 'ns-resize',
                  }}
                  onPointerDown={(e) => drag(e, sx, sy)}
                />
              );
            }),
          )}
        </div>
      </div>
      <div
        className="material absolute top-[68px] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-menu p-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <Button variant="ghost" onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}>
          {t('Reset')}
        </Button>
        <Button variant="ghost" onClick={close}>
          {t('Cancel')}
        </Button>
        <Button variant="primary" onClick={apply}>
          {t('Apply crop')}
        </Button>
      </div>
    </div>
  );
}

export function CropOverlay() {
  const el = useEditor((s) => (s.croppingId ? s.elements[s.croppingId] : undefined));
  return el?.type === 'image' ? <Cropper key={el.id} el={el} /> : null;
}
