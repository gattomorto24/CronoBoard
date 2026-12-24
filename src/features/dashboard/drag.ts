import type { Id } from '@/types/model';

/** Native drag and drop between board cards and the sidebar. */
export const BOARD_MIME = 'application/x-cronoboard-board';
export const FOLDER_MIME = 'application/x-cronoboard-folder';

export function startBoardDrag(e: React.DragEvent, id: Id, name: string): void {
  e.dataTransfer.setData(BOARD_MIME, id);
  e.dataTransfer.effectAllowed = 'move';
  const ghost = document.createElement('div');
  ghost.className = 'material fixed -top-24 left-0 max-w-56 truncate rounded-control px-3 py-1.5 text-small font-medium text-ink';
  ghost.textContent = name;
  document.body.append(ghost);
  e.dataTransfer.setDragImage(ghost, 14, 16);
  setTimeout(() => ghost.remove());
}
