import { memo } from 'react';
import { useElement } from '@/hooks/useElement';
import { useEditor } from '@/stores/editor';
import type { BoardElement, Id } from '@/types/model';
import { hasIntrinsicHeight } from './defaults';
import { describeElement } from './describe';
import { ChecklistView } from './views/ChecklistView';
import { CodeView } from './views/CodeView';
import { ConnectorView } from './views/ConnectorView';
import { DrawingView } from './views/DrawingView';
import { FileView } from './views/FileView';
import { ImageView } from './views/ImageView';
import { ShapeView } from './views/ShapeView';
import { StickyView } from './views/StickyView';
import { TableView } from './views/TableView';
import { TextBlock, typeStyles } from './views/TextBlock';
import { useAutoHeight } from '@/hooks/useAutoHeight';
import { t } from '@/lib/i18n';
import type { TextElement } from '@/types/model';

function TextView({ el }: { el: TextElement }) {
  const ref = useAutoHeight(el.id);
  return (
    <div ref={ref} style={typeStyles(el.text, 'var(--c-ink)')}>
      <TextBlock el={el} placeholder="Type something" label={t('Text')} hint />
    </div>
  );
}

function Content({ el }: { el: BoardElement }) {
  switch (el.type) {
    case 'sticky':
      return <StickyView el={el} />;
    case 'text':
      return <TextView el={el} />;
    case 'shape':
      return <ShapeView el={el} />;
    case 'connector':
      return <ConnectorView el={el} />;
    case 'drawing':
      return <DrawingView el={el} />;
    case 'image':
      return <ImageView el={el} />;
    case 'file':
      return <FileView el={el} />;
    case 'checklist':
      return <ChecklistView el={el} />;
    case 'table':
      return <TableView el={el} />;
    case 'code':
      return <CodeView el={el} />;
  }
}

/** Ids that should play the entrance animation, filled by whoever creates elements. */
export const entering = new Set<Id>();

/**
 * One positioned node per element. It subscribes to its own element only, so moving or
 * editing something re-renders that element and nothing else.
 */
export const ElementView = memo(function ElementView({ id }: { id: Id }) {
  const el = useElement(id);
  const editing = useEditor((s) => s.editingId === id);
  const selected = useEditor((s) => s.selection.includes(id));
  if (!el) return null;
  const connector = el.type === 'connector';
  return (
    <div
      className={`el ${entering.has(id) ? 'el-enter' : ''}`}
      data-element-id={id}
      data-type={el.type}
      data-editing={editing || undefined}
      role="group"
      aria-roledescription={t('Board element')}
      aria-label={describeElement(el)}
      aria-current={selected || undefined}
      tabIndex={-1}
      onAnimationEnd={() => entering.delete(id)}
      style={{
        ...(connector
          ? { pointerEvents: 'none' }
          : {
              transform: `translate(${el.x}px, ${el.y}px)${el.rotation ? ` rotate(${el.rotation}deg)` : ''}`,
              width: el.w,
              height: hasIntrinsicHeight(el) ? undefined : el.h,
            }),
        opacity: el.opacity,
        ...(el.type === 'drawing' && el.strokes.every((s) => s.brush === 'highlighter') ? { mixBlendMode: 'var(--ink-blend, multiply)' as 'multiply' } : {}),
      }}
    >
      <Content el={el} />
    </div>
  );
});
