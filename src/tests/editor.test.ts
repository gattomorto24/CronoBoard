import { beforeEach, describe, expect, it } from 'vitest';
import { diff, pushEntry, sealHistory, type HistoryEntry } from '@/features/canvas/logic/history';
import { change, closeEditor, openEditor, redo, reloadElements, seal, select, undo, update, useEditor, withGroups } from '@/stores/editor';
import { createBoard, loadBoard } from '@/storage/boards';
import type { Board } from '@/types/model';
import { make, resetDatabase } from './helpers';

const ids = () => useEditor.getState().order;
const el = (id: string) => useEditor.getState().elements[id];

describe('editor history', () => {
  let board: Board;

  beforeEach(async () => {
    await closeEditor();
    await resetDatabase();
    board = await createBoard({ name: 'Test' });
    openEditor(board, []);
  });

  it('undoes and redoes creation, edits and removal', () => {
    const note = make('sticky');
    change([note], { select: [note.id] });
    update(note.id, { x: 50 });
    change([], { remove: [note.id] });
    expect(ids()).toEqual([]);
    undo();
    expect(el(note.id)?.x).toBe(50);
    undo();
    expect(el(note.id)?.x).toBe(0);
    undo();
    expect(ids()).toEqual([]);
    redo();
    redo();
    expect(el(note.id)?.x).toBe(50);
    redo();
    expect(ids()).toEqual([]);
    redo();
    expect(ids()).toEqual([]);
  });

  it('turns continuous changes into one step, until sealed', () => {
    const note = make('sticky');
    change([note]);
    for (let x = 1; x <= 20; x++) update(note.id, { x }, { mergeKey: 'slider' });
    seal();
    update(note.id, { x: 99 }, { mergeKey: 'slider' });
    undo();
    expect(el(note.id)?.x).toBe(20);
    undo();
    expect(el(note.id)?.x).toBe(0);
  });

  it('drops the redo branch after a new change', () => {
    const note = make('sticky');
    change([note]);
    update(note.id, { x: 10 });
    undo();
    update(note.id, { x: 30 });
    redo();
    expect(el(note.id)?.x).toBe(30);
  });

  it('keeps bookkeeping out of the history', () => {
    const note = make('sticky');
    change([note]);
    update(note.id, { h: 400 }, { silent: true });
    expect(useEditor.getState().past).toHaveLength(1);
  });

  it('forgets selected elements that disappear', () => {
    const [a, b] = [make('sticky'), make('sticky')];
    change([a, b]);
    select([a.id, b.id]);
    change([], { remove: [a.id] });
    expect(useEditor.getState().selection).toEqual([b.id]);
    reloadElements([], board);
    expect(useEditor.getState().selection).toEqual([]);
  });

  it('extends a selection to whole groups', () => {
    const [a, b, c] = [make('sticky', { groupId: 'g' }), make('sticky', { groupId: 'g' }), make('sticky')];
    change([a, b, c]);
    expect(withGroups([a.id])).toEqual([a.id, b.id]);
    expect(withGroups([c.id])).toEqual([c.id]);
  });

  it('writes everything, undo included, before closing', async () => {
    const [a, b] = [make('sticky', { boardId: board.id }), make('sticky', { boardId: board.id })];
    change([a, b]);
    update(a.id, { x: 123 });
    change([], { remove: [b.id] });
    undo();
    await closeEditor();
    const stored = await loadBoard(board.id);
    expect(stored?.elements.map((e) => e.id).sort()).toEqual([a.id, b.id].sort());
    expect(stored?.elements.find((e) => e.id === a.id)?.x).toBe(123);
    expect(stored?.board.elementCount).toBe(2);
  });
});

describe('history entries', () => {
  const entry = (n: number, mergeKey: string | null = null): HistoryEntry => {
    const e = make('sticky', { x: n });
    return { ...diff({}, [e], [])!, mergeKey };
  };

  it('has a limit', () => {
    let past: HistoryEntry[] = [];
    for (let i = 0; i < 260; i++) past = pushEntry(past, entry(i));
    expect(past).toHaveLength(200);
  });

  it('merges only consecutive entries with the same key', () => {
    let past = pushEntry([], entry(1, 'a'));
    past = pushEntry(past, entry(2, 'a'));
    expect(past).toHaveLength(1);
    past = pushEntry(past, entry(3, 'b'));
    past = pushEntry(sealHistory(past), entry(4, 'b'));
    expect(past).toHaveLength(3);
  });

  it('ignores changes that change nothing', () => {
    const e = make('sticky');
    expect(diff({ [e.id]: e }, [e], ['missing'])).toBeNull();
  });
});
