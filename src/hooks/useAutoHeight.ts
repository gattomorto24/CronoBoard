import { useEffect, useRef } from 'react';
import { hasIntrinsicHeight } from '@/features/elements/defaults';
import { update, useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import type { BoardElement, Id } from '@/types/model';

/**
 * Keeps `h` in step with the rendered content. Text, lists, tables and code always hug
 * their content; sticky notes only ever grow. Measurements are not undoable steps.
 */
export function useAutoHeight(id: Id, extra = 0) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const { preview } = useInteraction.getState();
      const el = preview[id] ?? useEditor.getState().elements[id];
      if (!el || !node.offsetHeight) return;
      const content = Math.ceil(node.offsetHeight + extra);
      let h: number | null = null;
      if (hasIntrinsicHeight(el)) h = content;
      else if (el.type === 'sticky' && el.autoHeight && content > el.h) h = content;
      if (h === null || Math.abs(h - el.h) < 1) return;
      if (preview[id]) {
        useInteraction.setState((s) => ({ preview: { ...s.preview, [id]: { ...el, h } as BoardElement } }));
      } else update(id, { h }, { silent: true });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [id, extra]);
  return ref;
}
