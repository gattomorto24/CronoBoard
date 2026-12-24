import { createId } from '@/lib/id';
import { SCHEMA_VERSION } from '@/types/model';
import type { BoardElement, BoardSnapshot, Id } from '@/types/model';
import { db } from './db';

const KEEP = 24;

export async function saveSnapshot(boardId: Id, elements: BoardElement[], reason: BoardSnapshot['reason']): Promise<void> {
  await db.transaction('rw', db.snapshots, async () => {
    await db.snapshots.add({
      id: createId(),
      boardId,
      createdAt: Date.now(),
      reason,
      elementCount: elements.length,
      elements,
      schemaVersion: SCHEMA_VERSION,
    });
    const keys = await db.snapshots
      .where('[boardId+createdAt]')
      .between([boardId, 0], [boardId, Infinity])
      .primaryKeys();
    if (keys.length > KEEP) await db.snapshots.bulkDelete(keys.slice(0, keys.length - KEEP));
  });
}

/** Newest first. */
export const listSnapshots = async (boardId: Id): Promise<BoardSnapshot[]> =>
  (await db.snapshots.where('[boardId+createdAt]').between([boardId, 0], [boardId, Infinity]).toArray()).reverse();
