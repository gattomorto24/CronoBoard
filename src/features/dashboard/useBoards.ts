import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { elementText } from '@/features/elements/describe';
import { excerpt, fuzzyMatch } from '@/lib/fuzzy';
import { db } from '@/storage/db';
import type { Board, BoardSort, Folder, Id } from '@/types/model';

export const useBoards = (): Board[] | undefined => useLiveQuery(() => db.boards.toArray(), []);
export const useFolders = (): Folder[] => useLiveQuery(() => db.folders.orderBy('order').toArray(), []) ?? [];

export function sortBoards(boards: Board[], by: BoardSort): Board[] {
  return boards.toSorted((a, b) =>
    by === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) : by === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt,
  );
}

export interface ContentHit {
  boardId: Id;
  elementId: Id;
  text: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Looks inside notes, texts, lists, tables and code of every board that is not in the trash. */
export async function searchContent(query: string, limit = 40): Promise<ContentHit[]> {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const trashed = new Set(await db.boards.filter((b) => !!b.trashedAt).primaryKeys());
  const hits: ContentHit[] = [];
  await db.elements
    .filter((el) => el.type !== 'drawing' && el.type !== 'image' && !trashed.has(el.boardId))
    .until(() => hits.length >= limit)
    .each((el) => {
      const text = elementText(el);
      if (fold(text).includes(q)) hits.push({ boardId: el.boardId, elementId: el.id, text: excerpt(text, query) });
    });
  return hits;
}

/** Results for the current query; `null` while there is nothing to search for. */
export function useContentSearch(query: string): ContentHit[] | null {
  const [result, setResult] = useState<{ query: string; hits: ContentHit[] } | null>(null);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      searchContent(q).then(
        (hits) => alive && setResult({ query: q, hits }),
        (e: unknown) => console.warn('Search failed', e),
      );
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  return q.length < 2 ? null : (result?.hits ?? null);
}

/** Boards whose name or content matches, best names first. */
export function filterBoards(boards: Board[], query: string, hits: ContentHit[] | null): { board: Board; hit?: ContentHit }[] {
  if (!query.trim()) return boards.map((board) => ({ board }));
  const byBoard = new Map<Id, ContentHit>();
  for (const h of hits ?? []) if (!byBoard.has(h.boardId)) byBoard.set(h.boardId, h);
  return boards
    .flatMap((board) => {
      const name = fuzzyMatch(query, board.name);
      const hit = byBoard.get(board.id);
      if (!name && !hit) return [];
      return [{ board, score: name?.score ?? 0, ...(hit ? { hit } : {}) }];
    })
    .sort((a, b) => b.score - a.score);
}
