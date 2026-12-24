import { createId } from '@/lib/id';
import { SCHEMA_VERSION } from '@/types/model';
import type { Board, BoardElement, Id } from '@/types/model';
import { cloneElements } from './clone';
import { db } from './db';
import { migrateDocument, type RawDocument } from './schema/migrations';
import { DEFAULT_CANVAS, sanitizeBoard, sanitizeElement } from './schema/validate';

export const WORKSPACE_ID = 'default';

export interface NewBoard {
  name: string;
  folderId?: Id | null;
  color?: Board['color'];
  canvas?: Board['canvas'];
  elements?: BoardElement[];
}

export async function createBoard(input: NewBoard): Promise<Board> {
  const now = Date.now();
  const board: Board = {
    id: createId(),
    workspaceId: WORKSPACE_ID,
    name: input.name,
    color: input.color ?? 'blue',
    folderId: input.folderId ?? null,
    favorite: false,
    canvas: input.canvas ?? DEFAULT_CANVAS,
    viewport: null,
    createdAt: now,
    updatedAt: now,
    openedAt: null,
    trashedAt: null,
    elementCount: input.elements?.length ?? 0,
    schemaVersion: SCHEMA_VERSION,
  };
  const elements = cloneElements(input.elements ?? [], board.id);
  await db.transaction('rw', db.boards, db.elements, async () => {
    await db.boards.add(board);
    if (elements.length) await db.elements.bulkAdd(elements);
  });
  return board;
}

/** Loads a board, upgrading it in place when it was written by an older version. */
export async function loadBoard(id: Id): Promise<{ board: Board; elements: BoardElement[] } | null> {
  const board = await db.boards.get(id);
  if (!board) return null;
  const elements = await db.elements.where('boardId').equals(id).toArray();
  if (board.schemaVersion === SCHEMA_VERSION) return { board, elements };

  const raw = { board, elements } as unknown as RawDocument;
  const upgraded = migrateDocument(raw, board.schemaVersion);
  const nextBoard = sanitizeBoard(upgraded.board)!;
  const nextElements = upgraded.elements.map((e) => sanitizeElement(e, id)).filter((e) => e !== null);
  await db.transaction('rw', db.boards, db.elements, async () => {
    await db.elements.where('boardId').equals(id).delete();
    await db.elements.bulkPut(nextElements);
    await db.boards.put(nextBoard);
  });
  return { board: nextBoard, elements: nextElements };
}

export interface BoardChanges {
  upserts: BoardElement[];
  removals: Id[];
  board: Partial<Board>;
}

/** Writes only what changed, atomically. Resolves once the browser has committed it. */
export async function saveBoardChanges(id: Id, changes: BoardChanges): Promise<void> {
  await db.transaction('rw', db.boards, db.elements, async () => {
    if (changes.removals.length) await db.elements.bulkDelete(changes.removals);
    if (changes.upserts.length) await db.elements.bulkPut(changes.upserts);
    if (Object.keys(changes.board).length) await db.boards.update(id, changes.board);
  });
}

export const updateBoard = (id: Id, patch: Partial<Omit<Board, 'id'>>) => db.boards.update(id, patch);
export const renameBoard = (id: Id, name: string) => updateBoard(id, { name, updatedAt: Date.now() });
export const trashBoard = (id: Id) => updateBoard(id, { trashedAt: Date.now() });
export const restoreBoard = (id: Id) => updateBoard(id, { trashedAt: null });

export async function duplicateBoard(id: Id, name: string): Promise<Board | null> {
  const source = await loadBoard(id);
  if (!source) return null;
  const { board, elements } = source;
  const copy = await createBoard({ name, folderId: board.folderId, color: board.color, canvas: board.canvas, elements });
  const thumbnail = await db.thumbnails.get(id);
  if (thumbnail) await db.thumbnails.put({ ...thumbnail, boardId: copy.id });
  return copy;
}

export async function deleteBoardsForever(ids: Id[]): Promise<void> {
  await db.transaction('rw', db.boards, db.elements, db.snapshots, db.thumbnails, async () => {
    await db.elements.where('boardId').anyOf(ids).delete();
    await db.snapshots.where('boardId').anyOf(ids).delete();
    await db.thumbnails.bulkDelete(ids);
    await db.boards.bulkDelete(ids);
  });
}
