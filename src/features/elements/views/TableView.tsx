import { useEffect, useRef } from 'react';
import { readableInk } from '@/design-system/color';
import { cssColor, resolveColor } from '@/design-system/tokens';
import { useAutoHeight } from '@/hooks/useAutoHeight';
import { t } from '@/lib/i18n';
import { stopEditing, update, useEditor } from '@/stores/editor';
import { usePreferences } from '@/stores/preferences';
import { useViewport } from '@/stores/viewport';
import type { TableCell, TableElement } from '@/types/model';
import { useTableFocus } from '../tableFocus';
import { insertRow, parseTabular, pasteGrid, patchCell, resizeColumn } from '../tableOps';

function CellEditor({ el, row, col, cell }: { el: TableElement; row: number; col: number; cell: TableCell }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const go = (r: number, c: number) => {
    const width = el.columns.length;
    const index = r * width + c;
    if (index < 0) return;
    const nextRow = Math.floor(index / width);
    if (nextRow >= el.rows.length) {
      update(el.id, insertRow(el, el.rows.length));
    }
    useTableFocus.setState({ id: el.id, row: nextRow, col: index % width });
  };
  return (
    <textarea
      ref={ref}
      aria-label={t('Row {r}, column {c}', { r: row + 1, c: col + 1 })}
      value={cell.text}
      onChange={(e) => update<TableElement>(el.id, (x) => patchCell(x, row, col, { text: e.target.value }), { mergeKey: `cell:${el.id}:${row}:${col}` })}
      onPaste={(e) => {
        const grid = parseTabular(e.clipboardData.getData('text/plain'));
        if (!grid) return;
        e.preventDefault();
        update<TableElement>(el.id, (x) => pasteGrid(x, row, col, grid));
      }}
      onKeyDown={(e) => {
        const { selectionStart: a, selectionEnd: b, value } = e.currentTarget;
        const atStart = a === 0 && b === 0;
        const atEnd = a === value.length && b === value.length;
        if (e.key === 'Escape') stopEditing();
        else if (e.key === 'Tab') go(row, col + (e.shiftKey ? -1 : 1));
        else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) go(row + 1, col);
        else if (e.key === 'ArrowUp' && atStart && row > 0) go(row - 1, col);
        else if (e.key === 'ArrowDown' && atEnd && row < el.rows.length - 1) go(row + 1, col);
        else if (e.key === 'ArrowLeft' && atStart && col > 0) go(row, col - 1);
        else if (e.key === 'ArrowRight' && atEnd && col < el.columns.length - 1) go(row, col + 1);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    />
  );
}

export function TableView({ el }: { el: TableElement }) {
  const theme = usePreferences((s) => s.resolvedTheme);
  const editing = useEditor((s) => s.editingId === el.id);
  const selected = useEditor((s) => s.selection.length === 1 && s.selection[0] === el.id);
  const focus = useTableFocus();
  const root = useAutoHeight(el.id);
  const active = editing && focus.id === el.id ? focus : null;

  const startResize = (e: React.PointerEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = el.columns[index]!;
    const zoom = useViewport.getState().zoom;
    const key = `column:${el.id}:${index}:${e.timeStamp}`;
    const onMove = (ev: PointerEvent) =>
      update<TableElement>(el.id, (x) => resizeColumn(x, index, startWidth + (ev.clientX - startX) / zoom), { mergeKey: key });
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  let edge = 0;
  return (
    <div
      ref={root}
      className="card-el table-el relative"
      role="table"
      style={{ gridTemplateColumns: el.columns.map((c) => `${(c / el.w) * 100}%`).join(' ') }}
      onPointerDownCapture={(e) => {
        const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]');
        if (!cell) return;
        const [row, col] = cell.dataset['cell']!.split(':').map(Number) as [number, number];
        if (focus.id !== el.id || focus.row !== row || focus.col !== col) useTableFocus.setState({ id: el.id, row, col });
      }}
    >
      {el.rows.map((row, r) => (
        <div key={r} role="row" className="contents">
          {row.map((cell, c) => {
            const header = (el.headerRow && r === 0) || (el.headerColumn && c === 0);
            const isActive = active?.row === r && active.col === c;
            return (
              <div
                key={c}
                role={header ? 'columnheader' : 'cell'}
                className="table-cell"
                data-cell={`${r}:${c}`}
                data-header={header}
                data-active={isActive}
                data-last-col={c === row.length - 1}
                data-last-row={r === el.rows.length - 1}
                style={{
                  textAlign: cell.align,
                  ...(cell.fill ? { background: cssColor(cell.fill), color: readableInk(resolveColor(cell.fill, theme)) } : {}),
                }}
              >
                {/* The text stays in flow while editing: it is what gives the row its height. */}
                <span style={isActive ? { visibility: 'hidden' } : undefined}>{cell.text || '\u200b'}</span>
                {isActive && <CellEditor el={el} row={r} col={c} cell={cell} />}
              </div>
            );
          })}
        </div>
      ))}
      {(selected || editing) &&
        !el.locked &&
        el.columns.map((width, i) => {
          edge += width;
          return (
            <span
              key={i}
              className="table-col-handle"
              data-interactive
              aria-hidden
              style={{ left: `${(edge / el.w) * 100}%` }}
              onPointerDown={(e) => startResize(e, i)}
            />
          );
        })}
    </div>
  );
}
