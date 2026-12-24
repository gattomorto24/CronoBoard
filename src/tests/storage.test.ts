import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Autosaver, type SaveStatus } from '@/services/autosave';
import { deleteAssets, findUnusedAssets, putAsset } from '@/storage/assets';
import { createBoard, deleteBoardsForever, duplicateBoard, loadBoard, restoreBoard, saveBoardChanges, trashBoard } from '@/storage/boards';
import { db } from '@/storage/db';
import { createFolder, deleteFolder, ensureWorkspace, reorderFolders } from '@/storage/folders';
import { recoverJournals, writeJournal } from '@/storage/journal';
import { listSnapshots, saveSnapshot } from '@/storage/snapshots';
import type { ConnectorElement } from '@/types/model';
import { make, resetDatabase } from './helpers';

beforeEach(resetDatabase);

const same = (s: string) => s;

describe('boards', () => {
  it('saves only what changed and reads it back', async () => {
    const board = await createBoard({ name: 'One' });
    const [a, b] = [make('sticky', { boardId: board.id }), make('text', { boardId: board.id })];
    await saveBoardChanges(board.id, { upserts: [a, b], removals: [], board: {} });
    await saveBoardChanges(board.id, { upserts: [{ ...a, x: 77 }], removals: [b.id], board: { name: 'Two' } });
    const data = await loadBoard(board.id);
    expect(data?.board.name).toBe('Two');
    expect(data?.elements).toEqual([{ ...a, x: 77 }]);
    expect(await loadBoard('missing')).toBeNull();
  });

  it('duplicates with new ids and connectors that still work', async () => {
    const board = await createBoard({ name: 'One' });
    const [a, b] = [make('sticky', { boardId: board.id }), make('sticky', { boardId: board.id })];
    const line = make('connector', { boardId: board.id, from: { elementId: a.id, anchor: 'auto', x: 0, y: 0 }, to: { elementId: b.id, anchor: 'auto', x: 0, y: 0 } });
    await saveBoardChanges(board.id, { upserts: [a, b, line], removals: [], board: {} });
    const copy = (await duplicateBoard(board.id, 'Copy'))!;
    const { elements } = (await loadBoard(copy.id))!;
    const ids = elements.map((e) => e.id);
    expect(ids).toHaveLength(3);
    expect(ids.some((id) => [a.id, b.id, line.id].includes(id))).toBe(false);
    const wire = elements.find((e): e is ConnectorElement => e.type === 'connector')!;
    expect(ids).toContain(wire.from.elementId);
    expect(ids).toContain(wire.to.elementId);
    expect((await loadBoard(board.id))?.elements).toHaveLength(3);
  });

  it('goes to the trash, comes back, and only then disappears', async () => {
    const board = await createBoard({ name: 'One' });
    await saveBoardChanges(board.id, { upserts: [make('sticky', { boardId: board.id })], removals: [], board: {} });
    await saveSnapshot(board.id, [], 'manual');
    await trashBoard(board.id);
    expect((await db.boards.get(board.id))?.trashedAt).toBeTypeOf('number');
    await restoreBoard(board.id);
    expect((await db.boards.get(board.id))?.trashedAt).toBeNull();
    await deleteBoardsForever([board.id]);
    expect(await Promise.all([db.boards.count(), db.elements.count(), db.snapshots.count()])).toEqual([0, 0, 0]);
  });
});

describe('folders', () => {
  it('creates the workspace once', async () => {
    expect(await ensureWorkspace(same)).toBe(true);
    expect(await ensureWorkspace(same)).toBe(false);
    expect((await db.folders.orderBy('order').toArray()).map((f) => f.name)).toEqual(['Personal', 'School', 'Work', 'Projects']);
  });

  it('keeps the boards of a deleted folder', async () => {
    const folder = await createFolder('Trips');
    const board = await createBoard({ name: 'Rome', folderId: folder.id });
    await deleteFolder(folder.id);
    expect((await db.boards.get(board.id))?.folderId).toBeNull();
  });

  it('remembers a new order', async () => {
    const [a, b, c] = [await createFolder('a'), await createFolder('b'), await createFolder('c')];
    await reorderFolders([c.id, a.id, b.id]);
    expect((await db.folders.orderBy('order').toArray()).map((f) => f.name)).toEqual(['c', 'a', 'b']);
  });
});

describe('versions', () => {
  it('keeps the 24 most recent ones, newest first', async () => {
    let now = 1_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    for (; now < 1_030; now++) await saveSnapshot('b', [], 'auto');
    clock.mockRestore();
    const list = await listSnapshots('b');
    expect(list).toHaveLength(24);
    expect(list[0]!.createdAt).toBe(1_029);
    expect(list.at(-1)!.createdAt).toBe(1_006);
  });
});

describe('files', () => {
  it('stores the same content once', async () => {
    const one = await putAsset(new Blob(['same'], { type: 'text/plain' }), 'a.txt');
    const two = await putAsset(new Blob(['same'], { type: 'text/plain' }), 'b.txt');
    expect(two.id).toBe(one.id);
    expect(await db.assets.count()).toBe(1);
  });

  it('finds files no board, version or template needs any more', async () => {
    const board = await createBoard({ name: 'One' });
    const [used, versioned, lost] = [await putAsset(new Blob(['1']), '1'), await putAsset(new Blob(['22']), '2'), await putAsset(new Blob(['333']), '3')];
    await saveBoardChanges(board.id, { upserts: [make('image', { boardId: board.id, assetId: used.id })], removals: [], board: {} });
    await saveSnapshot(board.id, [make('image', { boardId: board.id, assetId: versioned.id })], 'auto');
    const unused = await findUnusedAssets();
    expect(unused).toEqual({ ids: [lost.id], bytes: 3 });
    await deleteAssets(unused.ids);
    expect(await db.assets.count()).toBe(2);
  });
});

describe('crash recovery', () => {
  it('replays changes that never reached the database', async () => {
    const board = await createBoard({ name: 'One' });
    const old = make('sticky', { boardId: board.id, updatedAt: 10 });
    const gone = make('sticky', { boardId: board.id, updatedAt: 10 });
    await saveBoardChanges(board.id, { upserts: [old, gone], removals: [], board: {} });
    const fresh = make('text', { boardId: board.id, updatedAt: 20 });
    writeJournal(board.id, { upserts: [{ ...old, x: 500, updatedAt: 20 }, fresh], removals: [gone.id], board: {} });
    expect(await recoverJournals()).toEqual([board.id]);
    const { elements } = (await loadBoard(board.id))!;
    expect(elements.map((e) => e.id).sort()).toEqual([old.id, fresh.id].sort());
    expect(elements.find((e) => e.id === old.id)?.x).toBe(500);
    expect(await recoverJournals()).toEqual([]);
  });

  it('never replaces newer data with an old journal', async () => {
    const board = await createBoard({ name: 'One' });
    const el = make('sticky', { boardId: board.id, x: 1, updatedAt: 50 });
    await saveBoardChanges(board.id, { upserts: [el], removals: [], board: {} });
    writeJournal(board.id, { upserts: [{ ...el, x: 999, updatedAt: 40 }], removals: [], board: {} });
    expect(await recoverJournals()).toEqual([]);
    expect((await loadBoard(board.id))?.elements[0]?.x).toBe(1);
  });

  it('survives a damaged journal', async () => {
    localStorage.setItem('cronoboard:pending:x', '{broken');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await recoverJournals()).toEqual([]);
    warn.mockRestore();
    expect(localStorage.getItem('cronoboard:pending:x')).toBeNull();
  });
});

describe('autosave', () => {
  const setup = (write: (...args: Parameters<typeof saveBoardChanges>) => Promise<void>) => {
    const statuses: string[] = [];
    const saver = new Autosaver('b', (status: SaveStatus, error) => statuses.push(error ? `${status}:${error}` : status), write as typeof saveBoardChanges);
    return { saver, statuses };
  };

  it('waits for a pause and writes once', async () => {
    vi.useFakeTimers();
    const write = vi.fn(() => Promise.resolve());
    const { saver, statuses } = setup(write);
    const el = make('sticky');
    for (let x = 0; x < 5; x++) {
      saver.queueElements([{ ...el, x }], []);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);
    vi.useRealTimers();
    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.calls[0]).toMatchObject(['b', { upserts: [{ x: 4 }] }]);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('does not wait for ever while changes keep coming', async () => {
    vi.useFakeTimers();
    const write = vi.fn(() => Promise.resolve());
    const { saver } = setup(write);
    for (let i = 0; i < 40; i++) {
      saver.queueElements([make('sticky')], []);
      await vi.advanceTimersByTimeAsync(100);
    }
    vi.useRealTimers();
    expect(write.mock.calls.length).toBeGreaterThanOrEqual(1);
    saver.dispose();
  });

  it('says "failed", keeps the data and retries', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    const write = vi.fn<typeof saveBoardChanges>().mockRejectedValueOnce(full).mockResolvedValue(undefined);
    const { saver, statuses } = setup(write);
    const [a, b] = [make('sticky'), make('sticky')];
    saver.queueElements([a], [b.id]);
    await saver.flush();
    expect(statuses.at(-1)).toBe('error:quota');
    expect(saver.pending).toBe(true);
    await saver.flush();
    expect(statuses.at(-1)).toBe('saved');
    expect(write.mock.calls[1]![1]).toMatchObject({ upserts: [a], removals: [b.id] });
    saver.dispose();
    log.mockRestore();
  });

  it('does not say "saved" while something newer is waiting', async () => {
    let finish = () => {};
    const { saver, statuses } = setup(() => new Promise<void>((r) => (finish = r)));
    saver.queueElements([make('sticky')], []);
    const first = saver.flush();
    saver.queueElements([make('sticky')], []);
    finish();
    await first;
    expect(statuses).not.toContain('saved');
    saver.dispose();
  });
});
