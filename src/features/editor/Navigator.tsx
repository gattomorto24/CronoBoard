import { Map as MapIcon, Maximize, Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import { resolveColor } from '@/design-system/tokens';
import { elementBounds } from '@/features/canvas/logic/bounds';
import { fitContent, resetZoom, zoomStep, zoomTo } from '@/features/commands/actions';
import { liveElement } from '@/hooks/useElement';
import { inflate, unionRects } from '@/lib/geometry';
import { t } from '@/lib/i18n';
import { useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { MAX_ZOOM, MIN_ZOOM, MINIMAP, setCamera, useViewport, visibleRect } from '@/stores/viewport';
import type { BoardElement, Rect } from '@/types/model';
import { useMinimap } from './useMinimap';

const { width: W, height: H } = MINIMAP;

function fillFor(el: BoardElement): string {
  switch (el.type) {
    case 'sticky':
      return el.color;
    case 'shape':
      return el.fill && el.fill !== 'surface' ? el.fill : 'line';
    case 'image':
    case 'file':
      return 'ink-3';
    case 'drawing':
      return el.strokes[0]?.color ?? 'ink';
    default:
      return 'line';
  }
}

/** Drawn from the real elements and camera, including whatever is being dragged right now. */
function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<{ rect: Rect; scale: number; ox: number; oy: number } | null>(null);
  const theme = usePreferences((s) => s.resolvedTheme);

  useEffect(() => {
    let frame = 0;
    const paint = () => {
      frame = 0;
      const node = canvas.current;
      const ctx = node?.getContext('2d');
      if (!node || !ctx) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      node.width = W * ratio;
      node.height = H * ratio;
      const { elements, order, selection } = useEditor.getState();
      const { preview } = useInteraction.getState();
      const items = order.map((id) => preview[id] ?? elements[id]!);
      const boxes = items.map((el) => (el.type === 'connector' && items.length > 400 ? null : elementBounds(el, liveElement)));
      const view = visibleRect();
      const rect = inflate(unionRects([...boxes.filter((b) => b !== null), view])!, 40);
      const scale = Math.min(W / rect.w, H / rect.h);
      const ox = (W - rect.w * scale) / 2;
      const oy = (H - rect.h * scale) / 2;
      world.current = { rect, scale, ox, oy };
      const map = (r: Rect): [number, number, number, number] => [
        ox + (r.x - rect.x) * scale,
        oy + (r.y - rect.y) * scale,
        Math.max(1.5, r.w * scale),
        Math.max(1.5, r.h * scale),
      ];
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const chosen = new Set(selection);
      items.forEach((el, i) => {
        const box = boxes[i];
        if (!box || el.type === 'connector') return;
        ctx.fillStyle = resolveColor(chosen.has(el.id) ? 'accent' : fillFor(el), theme);
        const [x, y, w, h] = map(box);
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, Math.min(2, w / 3, h / 3));
        ctx.fill();
      });
      const accent = getComputedStyle(node).getPropertyValue('--accent').trim() || resolveColor('accent', theme);
      const [x, y, w, h] = map(view);
      ctx.beginPath();
      ctx.roundRect(x + 0.75, y + 0.75, Math.max(4, w - 1.5), Math.max(4, h - 1.5), 3);
      ctx.fillStyle = `color-mix(in srgb, ${accent} 9%, transparent)`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = accent;
      ctx.stroke();
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(paint);
    };
    schedule();
    const offs = [useEditor.subscribe(schedule), useViewport.subscribe(schedule), useInteraction.subscribe((s, p) => s.preview !== p.preview && schedule())];
    return () => {
      cancelAnimationFrame(frame);
      offs.forEach((off) => off());
    };
  }, [theme]);

  const go = (e: React.PointerEvent) => {
    const m = world.current;
    if (!m) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = m.rect.x + (e.clientX - r.left - m.ox) / m.scale;
    const y = m.rect.y + (e.clientY - r.top - m.oy) / m.scale;
    const v = useViewport.getState();
    setCamera({ x: v.width / 2 - x * v.zoom, y: v.height / 2 - y * v.zoom });
  };

  return (
    <canvas
      ref={canvas}
      style={{ width: W, height: H }}
      className="block touch-none cursor-pointer"
      role="img"
      aria-label={t('Minimap: click or drag to move around the board')}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        go(e);
      }}
      onPointerMove={(e) => e.buttons && go(e)}
    />
  );
}

function ZoomField() {
  const zoom = useViewport((s) => Math.round(s.zoom * 100));
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className="tnum h-8 w-13 rounded-control bg-transparent text-center text-label font-medium text-ink-2 outline-none hover:bg-hover focus:bg-surface-2 focus:text-ink"
      aria-label={t('Zoom level')}
      inputMode="numeric"
      value={draft ?? `${zoom}%`}
      onFocus={(e) => {
        setDraft(String(zoom));
        const node = e.currentTarget;
        requestAnimationFrame(() => node.select());
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.blur();
        if (e.key !== 'Enter') return;
        const value = Number.parseFloat(e.currentTarget.value) / 100;
        if (Number.isFinite(value)) zoomTo(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)));
        e.currentTarget.blur();
      }}
    />
  );
}

export function Navigator() {
  const open = usePreferences((s) => s.minimapOpen);
  const visible = useMinimap();
  const min = useViewport((s) => s.zoom <= MIN_ZOOM + 0.001);
  const max = useViewport((s) => s.zoom >= MAX_ZOOM - 0.001);
  return (
    <div data-overlay-ui className="absolute right-3 bottom-3.5 z-20 flex flex-col items-end gap-2 max-lg:hidden">
      {visible && (
        <div className="material overflow-hidden rounded-menu">
          <Minimap />
        </div>
      )}
      <div className="material flex items-center gap-0.5 rounded-[14px] p-1" role="group" aria-label={t('Zoom')}>
        <IconButton icon={Minus} iconSize={16} tooltip="top" label={t('Zoom out')} shortcut="-" disabled={min} onClick={() => zoomStep(-1)} />
        <ZoomField />
        <IconButton icon={Plus} iconSize={16} tooltip="top" label={t('Zoom in')} shortcut="+" disabled={max} onClick={() => zoomStep(1)} />
        <span className="mx-1 h-5 w-px bg-[var(--material-line)]" aria-hidden />
        <IconButton icon={Maximize} iconSize={16} tooltip="top" label={t('Fit to content')} shortcut="1" onClick={() => fitContent()} />
        <IconButton icon={RotateCcw} iconSize={15} tooltip="top" label={t('Reset zoom')} shortcut="0" onClick={resetZoom} />
        <IconButton icon={MapIcon} iconSize={16} tooltip="top" label={t('Minimap')} active={open} aria-pressed={open} onClick={() => setPreferences({ minimapOpen: !open })} />
      </div>
    </div>
  );
}
