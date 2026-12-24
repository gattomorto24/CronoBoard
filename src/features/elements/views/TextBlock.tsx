import { lazy, Suspense } from 'react';
import { cssColor, FONT_STACKS } from '@/design-system/tokens';
import { isDocEmpty } from '@/features/text/doc';
import { loadTextEditor } from '@/features/text/entry';
import { RichTextView } from '@/features/text/RichTextView';
import { t } from '@/lib/i18n';
import { update, useEditor } from '@/stores/editor';
import type { RichNode, ShapeElement, StickyElement, TextElement, TextStyle } from '@/types/model';

const RichTextEditor = lazy(loadTextEditor);

export const typeStyles = (text: TextStyle, fallback: string): React.CSSProperties => ({
  fontFamily: FONT_STACKS[text.font],
  fontSize: text.size,
  fontWeight: text.weight,
  lineHeight: text.lineHeight,
  textAlign: text.align,
  color: text.color ? cssColor(text.color) : fallback,
});

interface Props {
  el: StickyElement | TextElement | ShapeElement;
  placeholder: string;
  label: string;
  /** Show the hint while the element is empty and idle. */
  hint?: boolean;
}

/** Static text that turns into an editor in place. */
export function TextBlock({ el, placeholder, label, hint = false }: Props) {
  const editing = useEditor((s) => s.editingId === el.id);
  const view = <RichTextView doc={el.content} placeholder={hint && isDocEmpty(el.content) ? placeholder : undefined} />;
  if (!editing) return view;
  const save = (content: RichNode) => update(el.id, { content }, { mergeKey: `text:${el.id}` });
  return (
    <Suspense fallback={view}>
      <RichTextEditor doc={el.content} placeholder={t(placeholder)} label={label} onChange={save} />
    </Suspense>
  );
}
