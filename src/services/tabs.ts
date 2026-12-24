import type { Id } from '@/types/model';

/** Tells other tabs of this browser that a board was saved. Nothing leaves the device. */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('cronoboard');

export const announceChange = (boardId: Id) => channel?.postMessage({ boardId });

export function onRemoteChange(boardId: Id, handler: () => void): () => void {
  if (!channel) return () => undefined;
  const listener = (e: MessageEvent<{ boardId?: Id }>) => {
    if (e.data.boardId === boardId) handler();
  };
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}
