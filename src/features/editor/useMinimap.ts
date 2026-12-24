import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useEditor } from '@/stores/editor';
import { usePreferences } from '@/stores/preferences';
import { useUi } from '@/stores/ui';

/** Whether the minimap is on screen. On short windows it gives its place to the inspector. */
export function useMinimap(): boolean {
  const wanted = usePreferences((s) => s.minimapOpen);
  const hasContent = useEditor((s) => s.order.length > 0);
  const inspector = useEditor((s) => s.selection.length > 0);
  const pinned = useUi((s) => s.inspectorOpen);
  const wide = useMediaQuery('(min-width: 1100px)');
  const tall = useMediaQuery('(min-height: 840px)');
  return wanted && wide && hasContent && (tall || !(inspector || pinned));
}
