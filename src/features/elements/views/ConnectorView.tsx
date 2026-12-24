import { useMemo } from 'react';
import { cssColor } from '@/design-system/tokens';
import { dashArray, headPath, routeConnector, type Route } from '@/features/connectors/route';
import { useElement } from '@/hooks/useElement';
import { t } from '@/lib/i18n';
import { stopEditing, update, useEditor } from '@/stores/editor';
import type { ArrowHead, ConnectorElement, Point } from '@/types/model';

export function useRoute(el: ConnectorElement): Route {
  const from = useElement(el.from.elementId);
  const to = useElement(el.to.elementId);
  return useMemo(
    () => routeConnector(el, (id) => (id === from?.id ? from : id === to?.id ? to : undefined)),
    [el, from, to],
  );
}

function Head({ kind, tip, dir, el }: { kind: ArrowHead; tip: Point; dir: Point; el: ConnectorElement }) {
  if (kind === 'none') return null;
  const color = cssColor(el.stroke);
  return (
    <path
      d={headPath(kind, tip, dir, el.strokeWidth)}
      fill={kind === 'arrow' ? 'none' : color}
      stroke={color}
      strokeWidth={kind === 'arrow' ? el.strokeWidth : 1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export function ConnectorView({ el }: { el: ConnectorElement }) {
  const route = useRoute(el);
  const editing = useEditor((s) => s.editingId === el.id);
  const dash = dashArray(el.strokeStyle, el.strokeWidth);
  return (
    <>
      <svg className="pointer-events-none absolute top-0 left-0 size-px overflow-visible" aria-hidden>
        <path d={route.d} fill="none" stroke="transparent" strokeWidth={Math.max(16, el.strokeWidth + 10)} style={{ pointerEvents: 'stroke' }} />
        <path
          d={route.d}
          fill="none"
          stroke={cssColor(el.stroke)}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash.join(' ') || undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Head kind={el.startHead} tip={route.start} dir={route.startDir} el={el} />
        <Head kind={el.endHead} tip={route.end} dir={route.endDir} el={el} />
      </svg>
      {(editing || el.label) && (
        <div
          className="pointer-events-auto absolute w-max max-w-[220px] -translate-1/2 rounded-sm bg-canvas px-2 py-0.5 text-center text-small font-medium text-ink"
          style={{ left: route.mid.x, top: route.mid.y }}
          data-editing={editing || undefined}
        >
          {editing ? (
            <input
              autoFocus
              aria-label={t('Connector label')}
              className="w-28 bg-transparent text-center outline-none"
              value={el.label}
              maxLength={200}
              placeholder={t('Label')}
              onChange={(e) => update(el.id, { label: e.target.value }, { mergeKey: `label:${el.id}` })}
              onBlur={stopEditing}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && stopEditing()}
            />
          ) : (
            el.label
          )}
        </div>
      )}
    </>
  );
}
