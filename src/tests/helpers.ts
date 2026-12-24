import { createElement } from '@/features/elements/defaults';
import type { ElementLookup } from '@/features/connectors/route';
import { db } from '@/storage/db';
import type { BoardElement, ElementOf, ElementType } from '@/types/model';

export const BOARD = 'board-test';

let counter = 0;

/** An element with a predictable id and position. */
export const make = <T extends ElementType>(type: T, over: Partial<ElementOf<T>> = {}): ElementOf<T> =>
  createElement(type, BOARD, { id: `${type}-${++counter}`, z: counter, x: 0, y: 0, ...over } as Partial<Omit<ElementOf<T>, 'type' | 'boardId'>>);

export const lookupIn =
  (elements: BoardElement[]): ElementLookup =>
  (id) =>
    elements.find((el) => el.id === id);

export const resetDatabase = async (): Promise<void> => {
  await db.delete();
  await db.open();
  localStorage.clear();
};
