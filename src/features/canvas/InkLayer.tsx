import { useEffect, useRef } from 'react';
import { useTools } from '@/stores/tools';
import { useViewport } from '@/stores/viewport';
import { cssColor } from '@/design-system/tokens';
import { registerInkCanvas } from './interactions/draw';

/** Drawing surface for the stroke in progress, plus a cursor the size of the brush. */
export function InkLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const { width, height, zoom } = useViewport();
  const mode = useTools((s) => s.drawMode);
  const brush = useTools((s) => (s.drawMode === 'eraser' ? null : s.brushes[s.drawMode]));
  useEffect(() => {
    registerInkCanvas(canvas.current);
    return () => registerInkCanvas(null);
  }, []);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const node = cursor.current;
      if (!node) return;
      const { left, top } = useViewport.getState();
      const over = (e.target as Element).closest?.('.board-canvas') && !(e.target as Element).closest('[data-overlay-ui]');
      node.style.opacity = over && e.pointerType !== 'touch' ? '1' : '0';
      node.style.transform = `translate(${e.clientX - left}px, ${e.clientY - top}px) translate(-50%, -50%)`;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const size = brush ? Math.max(4, brush.size * zoom) : 18;
  return (
    <>
      <canvas
        ref={canvas}
        className="pointer-events-none absolute inset-0 size-full"
        width={Math.round(width * ratio)}
        height={Math.round(height * ratio)}
        aria-hidden
      />
      <div
        ref={cursor}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 rounded-full opacity-0"
        style={{
          width: size,
          height: size,
          background: brush ? cssColor(brush.color) : 'rgb(255 255 255 / .5)',
          opacity: 0,
          boxShadow: mode === 'eraser' ? '0 0 0 1.5px var(--ink-2)' : '0 0 0 1px rgb(255 255 255 / .7), 0 0 0 1.5px rgb(23 23 40 / .15)',
        }}
      />
    </>
  );
}
