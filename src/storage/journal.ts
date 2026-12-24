import type { Id } from '@/types/model';
import { saveBoardChanges, type BoardChanges } from './boards';
import { db } from './db';
import { sanitizeElement } from './schema/validate';

/**
 * Safety net for tabs that close before an IndexedDB write finishes.
 * Holds only the handful of elements still pending, never a whole board, and is
 * removed as soon as the regular save succeeds.
 */
const PREFIX = 'cronoboard:pending:';
const MAX_CHARS = 1_000_000;

interface Journal {
  at: number;
  upserts: unknown[];
  removals: Id[];
}

export function writeJournal(boardId: Id, changes: BoardChanges): void {
  try {
    const journal: Journal = { at: Date.now(), upserts: changes.upserts, removals: changes.removals };
    const json = JSON.stringify(journal);
    if (json.length <= MAX_CHARS) localStorage.setItem(PREFIX + boardId, json);
  } catch {
    /* Best effort: the IndexedDB write is still in flight. */
  }
}

export function clearJournal(boardId: Id): void {
  try {
    localStorage.removeItem(PREFIX + boardId);
  } catch {
    /* Nothing was written either. */
  }
}

/** Replays unfinished saves. Returns the boards that were recovered. */
export async function recoverJournals(): Promise<Id[]> {
  const recovered: Id[] = [];
  let keys: string[];
  try {
    keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
  } catch {
    return recovered;
  }
  for (const key of keys) {
    const boardId = key.slice(PREFIX.length);
    try {
      const journal = JSON.parse(localStorage.getItem(key) ?? '') as Journal;
      if (await db.boards.get(boardId)) {
        const stored = new Map((await db.elements.where('boardId').equals(boardId).toArray()).map((e) => [e.id, e]));
        const upserts = journal.upserts
          .map((e) => sanitizeElement(e, boardId))
          .filter((e) => e !== null && (stored.get(e.id)?.updatedAt ?? 0) < e.updatedAt) as BoardChanges['upserts'];
        const removals = journal.removals.filter((id) => stored.has(id));
        if (upserts.length || removals.length) {
          await saveBoardChanges(boardId, { upserts, removals, board: { updatedAt: journal.at } });
          recovered.push(boardId);
        }
      }
      localStorage.removeItem(key);
    } catch (error) {
      console.warn('Could not replay pending changes', error);
      localStorage.removeItem(key);
    }
  }
  return recovered;
}
