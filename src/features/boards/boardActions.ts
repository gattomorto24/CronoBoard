import { navigate } from '@/app/router';
import { t, tn } from '@/lib/i18n';
import { createBoard, deleteBoardsForever, duplicateBoard, restoreBoard, trashBoard, updateBoard, type NewBoard } from '@/storage/boards';
import { isQuotaError } from '@/storage/errors';
import { autosaver } from '@/stores/editor';
import { usePreferences } from '@/stores/preferences';
import { askText, confirm, toast } from '@/stores/ui';
import type { Board, Folder, Id } from '@/types/model';
import { renameBoard } from '@/storage/boards';
import { createFolder, deleteFolder, renameFolder } from '@/storage/folders';
import { refreshThumbnail } from './thumbnails';

/** Board operations as the interface performs them: confirmations, undo and error messages included. */

export function reportError(error: unknown, fallback: string): void {
  console.error(error);
  toast('error', isQuotaError(error) ? t('Browser storage is full. Free some space in Settings and try again.') : fallback);
}

export async function newBoard(input: Partial<NewBoard> = {}): Promise<Board | null> {
  const { canvas, boardColor } = usePreferences.getState();
  try {
    const board = await createBoard({ name: t('Untitled board'), canvas, color: boardColor, ...input });
    if (input.elements?.length) void refreshThumbnail(board.id);
    navigate({ page: 'board', id: board.id });
    return board;
  } catch (error) {
    reportError(error, t('The board could not be created.'));
    return null;
  }
}

export async function renameWithPrompt(board: Board): Promise<void> {
  const name = await askText({ title: t('Rename board'), label: t('Name'), value: board.name, confirmLabel: t('Rename') });
  if (name && name !== board.name) await renameBoard(board.id, name);
}

export const copyName = (name: string) => t('{name} copy', { name });

export async function duplicateWithToast(board: Board): Promise<void> {
  try {
    const copy = await duplicateBoard(board.id, copyName(board.name));
    if (copy) toast('success', t('“{name}” duplicated.', { name: board.name }), { action: { label: t('Open'), run: () => navigate({ page: 'board', id: copy.id }) } });
  } catch (error) {
    reportError(error, t('The board could not be duplicated.'));
  }
}

export async function duplicateFromEditor(board: Board): Promise<void> {
  await autosaver()?.flush();
  await duplicateWithToast(board);
}

export async function trashWithUndo(boards: Pick<Board, 'id' | 'name'>[]): Promise<void> {
  await Promise.all(boards.map((b) => trashBoard(b.id)));
  const message = boards.length === 1 ? t('“{name}” moved to trash.', { name: boards[0]!.name }) : tn(boards.length, '{n} board moved to trash.', '{n} boards moved to trash.');
  toast('info', message, { duration: 7000, action: { label: t('Undo'), run: () => boards.forEach((b) => void restoreBoard(b.id)) } });
}

export async function restoreWithToast(board: Board): Promise<void> {
  await restoreBoard(board.id);
  toast('success', t('“{name}” restored.', { name: board.name }), { action: { label: t('Open'), run: () => navigate({ page: 'board', id: board.id }) } });
}

export async function deleteForever(boards: Board[]): Promise<void> {
  const one = boards.length === 1;
  const ok = await confirm({
    title: one ? t('Delete “{name}” forever?', { name: boards[0]!.name }) : t('Empty the trash?'),
    message: one
      ? t('The board and its version history will be erased from this browser. This cannot be undone.')
      : tn(boards.length, '{n} board will be erased from this browser. This cannot be undone.', '{n} boards will be erased from this browser. This cannot be undone.'),
    confirmLabel: t('Delete forever'),
    danger: true,
  });
  if (!ok) return;
  try {
    await deleteBoardsForever(boards.map((b) => b.id));
    toast('success', tn(boards.length, '{n} board deleted.', '{n} boards deleted.'));
  } catch (error) {
    reportError(error, t('The board could not be deleted.'));
  }
}

export const moveToFolder = async (board: Board, folder: Folder | null): Promise<void> => {
  if (board.folderId === (folder?.id ?? null)) return;
  const previous = board.folderId;
  await updateBoard(board.id, { folderId: folder?.id ?? null });
  toast('success', folder ? t('Moved to {name}.', { name: folder.name }) : t('Removed from folder.'), {
    action: { label: t('Undo'), run: () => void updateBoard(board.id, { folderId: previous }) },
  });
};

export async function promptNewFolder(): Promise<Folder | null> {
  const name = await askText({ title: t('New folder'), label: t('Name'), value: '', confirmLabel: t('Create') });
  return name ? createFolder(name) : null;
}

export async function promptRenameFolder(folder: Folder): Promise<void> {
  const name = await askText({ title: t('Rename folder'), label: t('Name'), value: folder.name, confirmLabel: t('Rename') });
  if (name) await renameFolder(folder.id, name);
}

export async function removeFolder(folder: Folder, boards: number, currentFolder: Id | null): Promise<void> {
  const ok = await confirm({
    title: t('Delete the folder “{name}”?', { name: folder.name }),
    message: boards ? tn(boards, 'The board inside is kept and moves out of the folder.', 'The {n} boards inside are kept and move out of the folder.') : t('The folder is empty.'),
    confirmLabel: t('Delete folder'),
    danger: true,
  });
  if (!ok) return;
  if (currentFolder === folder.id) navigate({ page: 'home' });
  await deleteFolder(folder.id);
}
