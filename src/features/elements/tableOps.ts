import type { TableCell, TableElement } from '@/types/model';
import { tableCell } from './defaults';

const total = (columns: number[]) => columns.reduce((a, b) => a + b, 0);
const withColumns = (el: TableElement, columns: number[], rows: TableCell[][]): TableElement => ({
  ...el,
  columns,
  rows,
  w: total(columns),
});

export function insertRow(el: TableElement, at: number): TableElement {
  const model = el.rows[Math.min(at, el.rows.length - 1)];
  const row = el.columns.map((_, i) => ({ ...tableCell(), align: model?.[i]?.align ?? ('left' as const) }));
  return { ...el, rows: el.rows.toSpliced(at, 0, row) };
}

export const removeRow = (el: TableElement, at: number): TableElement =>
  el.rows.length > 1 ? { ...el, rows: el.rows.toSpliced(at, 1) } : el;

export function insertColumn(el: TableElement, at: number): TableElement {
  const width = el.columns[Math.min(at, el.columns.length - 1)] ?? 140;
  return withColumns(
    el,
    el.columns.toSpliced(at, 0, width),
    el.rows.map((row) => row.toSpliced(at, 0, tableCell())),
  );
}

export const removeColumn = (el: TableElement, at: number): TableElement =>
  el.columns.length > 1
    ? withColumns(el, el.columns.toSpliced(at, 1), el.rows.map((row) => row.toSpliced(at, 1)))
    : el;

export const resizeColumn = (el: TableElement, at: number, width: number): TableElement =>
  withColumns(el, el.columns.with(at, Math.max(48, Math.round(width))), el.rows);

export const patchCell = (el: TableElement, r: number, c: number, patch: Partial<TableCell>): TableElement => {
  const row = el.rows[r];
  const cell = row?.[c];
  return row && cell ? { ...el, rows: el.rows.with(r, row.with(c, { ...cell, ...patch })) } : el;
};

/** Tab-separated text from a spreadsheet, or `null` when it is just text. */
export function parseTabular(text: string): string[][] | null {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  if (!lines.some((l) => l.includes('\t'))) return null;
  const rows = lines.map((l) => l.split('\t'));
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array<string>(width - r.length).fill('')]);
}

/** Writes a grid starting at a cell, growing the table when it does not fit. */
export function pasteGrid(el: TableElement, r: number, c: number, grid: string[][]): TableElement {
  let next = el;
  while (next.rows.length < r + grid.length) next = insertRow(next, next.rows.length);
  while (next.columns.length < c + (grid[0]?.length ?? 0)) next = insertColumn(next, next.columns.length);
  const rows = next.rows.map((row, y) =>
    row.map((cell, x) => {
      const value = grid[y - r]?.[x - c];
      return value === undefined ? cell : { ...cell, text: value };
    }),
  );
  return { ...next, rows };
}

export const gridToCells = (grid: string[][]): TableCell[][] => grid.map((row) => row.map((text) => tableCell(text)));
