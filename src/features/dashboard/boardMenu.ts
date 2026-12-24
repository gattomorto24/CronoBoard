import { createElement } from 'react';
import { ExternalLink, Folder as FolderIcon, FolderInput, FolderPlus, CopyPlus, Download, Palette, Pencil, RotateCcw, SquareArrowOutUpRight, Star, StarOff, Trash2 } from 'lucide-react';
import { navigate, routeHash } from '@/app/router';
import type { MenuEntry } from '@/components/ui/Menu';
import { BOARD_COLORS, cssColor } from '@/design-system/tokens';
import {
  deleteForever,
  duplicateWithToast,
  moveToFolder,
  promptNewFolder,
  renameWithPrompt,
  reportError,
  restoreWithToast,
  trashWithUndo,
} from '@/features/boards/boardActions';
import { downloadBlob } from '@/lib/download';
import { fileName } from '@/lib/format';
import { t } from '@/lib/i18n';
import { updateBoard } from '@/storage/boards';
import { toast } from '@/stores/ui';
import type { Board, Folder } from '@/types/model';

export async function downloadBoardFile(board: Board): Promise<void> {
  try {
    const { exportBoardFile } = await import('@/features/import-export/archive');
    downloadBlob(await exportBoardFile(board.id), fileName(board.name, 'cronoboard'));
    toast('success', t('“{name}” exported.', { name: board.name }));
  } catch (error) {
    reportError(error, t('The board could not be exported.'));
  }
}

const dot = (color: string) => createElement('span', { className: 'grid size-[15px] place-items-center', children: createElement('span', { className: 'size-3 rounded-full', style: { background: cssColor(color) } }) });

export function boardMenu(board: Board, folders: Folder[]): MenuEntry[] {
  if (board.trashedAt) {
    return [
      { label: t('Restore'), icon: RotateCcw, onSelect: () => void restoreWithToast(board) },
      { type: 'separator' },
      { label: t('Delete forever'), icon: Trash2, danger: true, onSelect: () => void deleteForever([board]) },
    ];
  }
  const colorNames: Record<string, string> = {
    blue: t('Blue'),
    teal: t('Teal'),
    green: t('Green'),
    yellow: t('Yellow'),
    orange: t('Orange'),
    red: t('Red'),
    pink: t('Pink'),
    gray: t('Gray'),
  };
  return [
    { label: t('Open'), icon: SquareArrowOutUpRight, onSelect: () => navigate({ page: 'board', id: board.id }) },
    { label: t('Open in new tab'), icon: ExternalLink, onSelect: () => void window.open(routeHash({ page: 'board', id: board.id }), '_blank') },
    { type: 'separator' },
    { label: t('Rename'), icon: Pencil, onSelect: () => void renameWithPrompt(board) },
    { label: t('Duplicate'), icon: CopyPlus, onSelect: () => void duplicateWithToast(board) },
    {
      label: board.favorite ? t('Remove from favorites') : t('Add to favorites'),
      icon: board.favorite ? StarOff : Star,
      onSelect: () => void updateBoard(board.id, { favorite: !board.favorite }),
    },
    {
      type: 'sub',
      label: t('Colour'),
      icon: Palette,
      items: BOARD_COLORS.map((color) => ({ label: colorNames[color]!, leading: dot(color), checked: board.color === color, onSelect: () => void updateBoard(board.id, { color }) })),
    },
    {
      type: 'sub',
      label: t('Move to'),
      icon: FolderInput,
      items: [
        ...folders.map((f): MenuEntry => ({ label: f.name, icon: FolderIcon, checked: board.folderId === f.id, onSelect: () => void moveToFolder(board, f) })),
        { type: 'separator' },
        { label: t('No folder'), checked: !board.folderId, onSelect: () => void moveToFolder(board, null) },
        {
          label: t('New folder…'),
          icon: FolderPlus,
          onSelect: () => void promptNewFolder().then((f) => f && moveToFolder(board, f)),
        },
      ],
    },
    { label: t('Export as .cronoboard'), icon: Download, onSelect: () => void downloadBoardFile(board) },
    { type: 'separator' },
    { label: t('Move to trash'), icon: Trash2, danger: true, onSelect: () => void trashWithUndo([board]) },
  ];
}
