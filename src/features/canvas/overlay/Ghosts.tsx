import { useEffect, useRef } from 'react';
import { removalListeners } from '@/features/commands/actions';
import { prefersReducedMotion } from '@/stores/preferences';
import { useViewport } from '@/stores/viewport';

/** Lets deleted elements fade out by animating a clone of their last rendered frame. */
export function Ghosts() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onRemove = (ids: string[]) => {
      const host = layer.current;
      const area = host?.parentElement;
      if (!host || !area || ids.length > 40 || prefersReducedMotion()) return;
      const origin = area.getBoundingClientRect();
      const { zoom } = useViewport.getState();
      for (const id of ids) {
        const node = area.querySelector<HTMLElement>(`[data-element-id="${id}"]`);
        if (!node || node.dataset['type'] === 'connector') continue;
        const box = node.getBoundingClientRect();
        const clone = node.cloneNode(true) as HTMLElement;
        const w = node.offsetWidth;
        const h = node.offsetHeight;
        clone.removeAttribute('data-element-id');
        clone.style.transform = `${/rotate\([^)]*\)/.exec(node.style.transform)?.[0] ?? ''}`;
        const ghost = document.createElement('div');
        ghost.className = 'el-ghost';
        // Scale through `zoom`-sized wrapper so the exit animation is free to use `scale`.
        ghost.style.cssText = `left:${box.left - origin.left + (box.width - w * zoom) / 2}px;top:${box.top - origin.top + (box.height - h * zoom) / 2}px;width:${w * zoom}px;height:${h * zoom}px`;
        const inner = document.createElement('div');
        inner.style.cssText = `transform:scale(${zoom});transform-origin:0 0;width:${w}px;height:${h}px;position:relative`;
        inner.append(clone);
        ghost.append(inner);
        ghost.addEventListener('animationend', (e) => e.target === ghost && ghost.remove());
        host.append(ghost);
      }
    };
    removalListeners.add(onRemove);
    return () => {
      removalListeners.delete(onRemove);
    };
  }, []);
  return <div ref={layer} className="overlay" aria-hidden />;
}
