import { readableInk } from '@/design-system/color';
import { cssColor, resolveColor } from '@/design-system/tokens';
import { useAutoHeight } from '@/hooks/useAutoHeight';
import { t } from '@/lib/i18n';
import { update, useEditor } from '@/stores/editor';
import { usePreferences } from '@/stores/preferences';
import type { StickyElement } from '@/types/model';
import { STICKY_PADDING } from '../metrics';
import { AutoTextarea } from './AutoTextarea';
import { TextBlock, typeStyles } from './TextBlock';



export function StickyView({ el }: { el: StickyElement }) {
  const theme = usePreferences((s) => s.resolvedTheme);
  const editing = useEditor((s) => s.editingId === el.id);
  const inner = useAutoHeight(el.id, STICKY_PADDING * 2);
  const ink = readableInk(resolveColor(el.color, theme));
  return (
    <div className="sticky" data-shadow={el.shadow} style={{ background: cssColor(el.color), ...typeStyles(el.text, ink) }}>
      <div ref={inner}>
        {el.title !== null &&
          (editing ? (
            <AutoTextarea
              className="sticky-title"
              aria-label={t('Title')}
              placeholder={t('Title')}
              value={el.title}
              maxLength={500}
              onValue={(title) => update(el.id, { title }, { mergeKey: `title:${el.id}` })}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                e.currentTarget.closest('.sticky')?.querySelector<HTMLElement>('.ProseMirror')?.focus();
              }}
              style={{ textAlign: el.text.align }}
            />
          ) : (
            <div className="sticky-title whitespace-pre-wrap" style={{ textAlign: el.text.align, opacity: el.title ? 1 : 0.42 }}>
              {el.title || t('Title')}
            </div>
          ))}
        <TextBlock el={el} placeholder="Write something" label={t('Sticky note text')} />
      </div>
    </div>
  );
}
