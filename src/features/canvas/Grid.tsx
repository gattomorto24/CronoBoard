import { useEffect, useRef } from 'react';
import { useEditor } from '@/stores/editor';
import { useViewport } from '@/stores/viewport';

/** Keeps the spacing on screen between roughly 16 and 40 px, whatever the zoom. */
export function adaptiveStep(size: number, zoom: number): number {
  let step = size;
  while (step * zoom < 16) step *= 2;
  while (step * zoom > 64 && step > 8) step /= 2;
  return step;
}

export function Grid() {
  const ref = useRef<HTMLDivElement>(null);
  const type = useEditor((s) => s.board?.canvas.grid ?? 'dots');
  const size = useEditor((s) => s.board?.canvas.gridSize ?? 24);
  useEffect(() => {
    const paint = () => {
      const node = ref.current;
      if (!node || type === 'blank') return;
      const { x, y, zoom } = useViewport.getState();
      const step = adaptiveStep(size, zoom) * zoom;
      // Dots sit on the intersections, so their tiles are shifted by half a step.
      const shift = type === 'dots' ? step / 2 : 0;
      node.style.backgroundSize = type === 'lines' ? `100% ${step}px` : `${step}px ${step}px`;
      node.style.backgroundPosition = `${(x % step) - shift}px ${(y % step) - shift}px`;
    };
    paint();
    return useViewport.subscribe(paint);
  }, [type, size]);
  if (type === 'blank') return null;
  const line = 'color-mix(in srgb, var(--c-grid) 60%, transparent) 1px, transparent 1px';
  const image = {
    dots: 'radial-gradient(circle, var(--c-grid) 1.1px, transparent 1.6px)',
    grid: `linear-gradient(to right, ${line}), linear-gradient(to bottom, ${line})`,
    lines: `linear-gradient(to bottom, ${line})`,
  }[type];
  return <div ref={ref} className="board-grid" style={{ backgroundImage: image }} aria-hidden />;
}
