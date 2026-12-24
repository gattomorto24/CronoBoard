import { readableInk } from '@/design-system/color';
import { cssColor, resolveColor } from '@/design-system/tokens';
import { dashArray } from '@/features/connectors/route';
import { isDocEmpty } from '@/features/text/doc';
import { t } from '@/lib/i18n';
import { useEditor } from '@/stores/editor';
import { usePreferences } from '@/stores/preferences';
import type { ShapeElement } from '@/types/model';
import { labelPadding, labelInsets, shapePath } from '../shapePath';
import { TextBlock, typeStyles } from './TextBlock';

const ALIGN = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } as const;

export function ShapeView({ el }: { el: ShapeElement }) {
  const theme = usePreferences((s) => s.resolvedTheme);
  const editing = useEditor((s) => s.editingId === el.id);
  const ink = el.fill ? readableInk(resolveColor(el.fill, theme)) : 'var(--c-ink)';
  const [l, tp, r, b] = labelInsets(el.shape);
  const [px, py] = labelPadding(el);
  const dash = dashArray(el.strokeStyle, el.strokeWidth);
  return (
    <>
      <svg
        className="absolute inset-0 overflow-visible"
        width={el.w}
        height={el.h}
        style={el.shadow ? { filter: 'drop-shadow(0 6px 10px rgb(23 23 40 / .12)) drop-shadow(0 1px 1px rgb(23 23 40 / .06))' } : undefined}
        aria-hidden
      >
        <path
          d={shapePath(el)}
          fill={el.fill ? cssColor(el.fill) : 'transparent'}
          stroke={el.stroke ? cssColor(el.stroke) : 'none'}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash.join(' ') || undefined}
          strokeLinecap={el.strokeStyle === 'dotted' ? 'round' : 'butt'}
          strokeLinejoin="round"
        />
      </svg>
      {(editing || !isDocEmpty(el.content)) && (
        <div
          className="absolute flex flex-col overflow-hidden"
          style={{
            left: `${l * 100}%`,
            top: `${tp * 100}%`,
            right: `${r * 100}%`,
            bottom: `${b * 100}%`,
            padding: `${py}px ${px}px`,
            justifyContent: `safe ${ALIGN[el.verticalAlign]}`,
            ...typeStyles(el.text, ink),
          }}
        >
          <TextBlock el={el} placeholder="Label" label={t('Shape label')} />
        </div>
      )}
    </>
  );
}
