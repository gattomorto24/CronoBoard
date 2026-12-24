import { ArrowDown, ArrowUp, GripVertical, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Checkbox } from '@/components/ui/controls';
import { cssColor } from '@/design-system/tokens';
import { useAutoHeight } from '@/hooks/useAutoHeight';
import { createId } from '@/lib/id';
import { t, tn } from '@/lib/i18n';
import { startEditing, stopEditing, update, useEditor } from '@/stores/editor';
import type { ChecklistElement, ChecklistItem } from '@/types/model';
import { AutoTextarea } from './AutoTextarea';

const newItem = (text = ''): ChecklistItem => ({ id: createId(), text, done: false });

export function ChecklistView({ el }: { el: ChecklistElement }) {
  const editing = useEditor((s) => s.editingId === el.id);
  const root = useAutoHeight(el.id);
  const [dragging, setDragging] = useState<string | null>(null);
  // Focus requests survive the re-render that creates or removes the target row.
  const focusNext = useRef<{ id: string; at: 'start' | 'end' } | null>(null);

  const done = el.items.filter((i) => i.done).length;
  const visible = el.hideDone ? el.items.filter((i) => !i.done) : el.items;
  const save = (items: ChecklistItem[], mergeKey?: string) => update<ChecklistElement>(el.id, { items }, mergeKey ? { mergeKey } : {});
  const patch = (id: string, change: Partial<ChecklistItem>, mergeKey?: string) =>
    save(el.items.map((i) => (i.id === id ? { ...i, ...change } : i)), mergeKey);

  const insertAfter = (index: number, text = '') => {
    const item = newItem(text);
    focusNext.current = { id: item.id, at: 'start' };
    return el.items.toSpliced(index + 1, 0, item);
  };
  const move = (id: string, step: number) => {
    const from = el.items.findIndex((i) => i.id === id);
    const to = from + step;
    if (to < 0 || to >= el.items.length) return;
    focusNext.current = { id, at: 'end' };
    save(el.items.toSpliced(from, 1).toSpliced(to, 0, el.items[from]!));
  };
  const remove = (id: string) => {
    const index = visible.findIndex((i) => i.id === id);
    const neighbour = visible[index - 1] ?? visible[index + 1];
    if (neighbour) focusNext.current = { id: neighbour.id, at: 'end' };
    save(el.items.filter((i) => i.id !== id));
  };

  const register = (id: string) => (node: HTMLTextAreaElement | null) => {
    if (!node || focusNext.current?.id !== id) return;
    const { at } = focusNext.current;
    focusNext.current = null;
    node.focus();
    const caret = at === 'end' ? node.value.length : 0;
    node.setSelectionRange(caret, caret);
  };

  const onItemKey = (e: React.KeyboardEvent<HTMLTextAreaElement>, item: ChecklistItem) => {
    const { selectionStart, selectionEnd, value } = e.currentTarget;
    const index = el.items.indexOf(item);
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (e.metaKey || e.ctrlKey) return patch(item.id, { done: !item.done });
      const items = insertAfter(index, value.slice(selectionEnd));
      save(items.map((i) => (i.id === item.id ? { ...i, text: value.slice(0, selectionStart) } : i)));
    } else if (e.key === 'Backspace' && selectionStart === 0 && selectionEnd === 0 && el.items.length > 1) {
      if (value) return;
      e.preventDefault();
      remove(item.id);
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      move(item.id, e.key === 'ArrowUp' ? -1 : 1);
    } else if ((e.key === 'ArrowUp' && selectionStart === 0) || (e.key === 'ArrowDown' && selectionEnd === value.length)) {
      const rows = [...(root.current?.querySelectorAll('textarea') ?? [])];
      rows[rows.indexOf(e.currentTarget) + (e.key === 'ArrowUp' ? -1 : 1)]?.focus();
      e.preventDefault();
    }
  };

  /** Rows swap as soon as the pointer crosses the middle of a neighbour. */
  const onGrip = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(id);
    const onMove = (ev: PointerEvent) => {
      const current = useEditor.getState().elements[el.id] as ChecklistElement | undefined;
      const rows = [...(root.current?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];
      const over = rows.find((r) => {
        const box = r.getBoundingClientRect();
        return ev.clientY >= box.top && ev.clientY <= box.bottom;
      })?.dataset['item'];
      if (!current || !over || over === id) return;
      const from = current.items.findIndex((i) => i.id === id);
      const to = current.items.findIndex((i) => i.id === over);
      const box = rows.find((r) => r.dataset['item'] === over)!.getBoundingClientRect();
      const crossed = to > from ? ev.clientY > box.top + box.height / 2 : ev.clientY < box.top + box.height / 2;
      if (!crossed) return;
      const items = current.items.toSpliced(from, 1).toSpliced(to, 0, current.items[from]!);
      update<ChecklistElement>(el.id, { items }, { mergeKey: `reorder:${el.id}:${id}` });
    };
    const onUp = () => {
      setDragging(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      ref={root}
      className="card-el checklist"
      style={{ '--check': cssColor(el.color) } as React.CSSProperties}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        stopEditing();
      }}
    >
      <div className="flex items-start gap-3">
        {editing ? (
          <AutoTextarea
            className="checklist-title"
            aria-label={t('Checklist title')}
            placeholder={t('Checklist')}
            value={el.title}
            maxLength={500}
            autoFocus={!el.title}
            onValue={(title) => update(el.id, { title }, { mergeKey: `title:${el.id}` })}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              root.current?.querySelectorAll('textarea')[1]?.focus();
            }}
          />
        ) : (
          <div className="checklist-title" style={el.title ? undefined : { color: 'var(--c-ink-3)' }}>
            {el.title || t('Checklist')}
          </div>
        )}
        <span className="tnum shrink-0 pt-0.5 text-label text-ink-2" title={tn(done, '{n} task done', '{n} tasks done')}>
          {done}/{el.items.length}
        </span>
      </div>
      <div
        className="mt-2 mb-2 h-1 overflow-hidden rounded-full bg-[var(--c-surface-2)]"
        role="progressbar"
        aria-label={t('Progress')}
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={el.items.length}
      >
        <div
          className="h-full rounded-full transition-[width] duration-200"
          style={{ width: `${el.items.length ? (done / el.items.length) * 100 : 0}%`, background: 'var(--check)' }}
        />
      </div>
      {visible.map((item) => (
        <div key={item.id} className="checklist-row" data-item={item.id} data-done={item.done} data-dragging={dragging === item.id}>
          <Checkbox
            data-interactive
            label={item.text || t('Task')}
            checked={item.done}
            onChange={(value) => patch(item.id, { done: value })}
          />
          {editing ? (
            <>
              <AutoTextarea
                className="checklist-text"
                aria-label={t('Task')}
                placeholder={t('New task')}
                value={item.text}
                maxLength={5000}
                inputRef={register(item.id)}
                onValue={(text) => patch(item.id, { text }, `item:${item.id}`)}
                onKeyDown={(e) => onItemKey(e, item)}
              />
              <span className="row-tools">
                <button type="button" className="icon-btn cursor-grab touch-none" style={{ '--size': '24px' } as React.CSSProperties} aria-label={t('Drag to reorder')} tabIndex={-1} onPointerDown={(e) => onGrip(e, item.id)}>
                  <GripVertical size={14} aria-hidden />
                </button>
                <button type="button" className="icon-btn sr-only focus:not-sr-only" aria-label={t('Move up')} onClick={() => move(item.id, -1)}>
                  <ArrowUp size={14} aria-hidden />
                </button>
                <button type="button" className="icon-btn sr-only focus:not-sr-only" aria-label={t('Move down')} onClick={() => move(item.id, 1)}>
                  <ArrowDown size={14} aria-hidden />
                </button>
                <button type="button" className="icon-btn" style={{ '--size': '24px' } as React.CSSProperties} aria-label={t('Delete task')} onClick={() => remove(item.id)}>
                  <X size={14} aria-hidden />
                </button>
              </span>
            </>
          ) : (
            <span className="checklist-text" style={item.text ? undefined : { color: 'var(--c-ink-3)' }}>
              {item.text || t('New task')}
            </span>
          )}
        </div>
      ))}
      {el.hideDone && done > 0 && (
        <button
          type="button"
          data-interactive
          className="py-1 text-label text-ink-2 hover:text-ink"
          onClick={() => update<ChecklistElement>(el.id, { hideDone: false })}
        >
          {tn(done, 'Show {n} completed task', 'Show {n} completed tasks')}
        </button>
      )}
      {editing && (
        <button
          type="button"
          className="flex items-center gap-2.5 py-1.5 text-ink-2 hover:text-ink"
          onClick={() => {
            const items = insertAfter(el.items.length - 1);
            save(items);
            startEditing(el.id);
          }}
        >
          <span className="grid size-[18px] place-items-center">
            <Plus size={15} aria-hidden />
          </span>
          {t('Add task')}
        </button>
      )}
    </div>
  );
}
