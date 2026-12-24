import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronLeft,
  Command,
  CopyPlus,
  Ellipsis,
  Folder as FolderIcon,
  Keyboard,
  Redo2,
  Search,
  Settings,
  Share,
  SlidersHorizontal,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { navigate } from '@/app/router';
import { IconButton } from '@/components/ui/Button';
import { InlineText } from '@/components/ui/controls';
import { Menu, type MenuEntry } from '@/components/ui/Menu';
import { Tooltip } from '@/components/ui/Tooltip';
import { cssColor } from '@/design-system/tokens';
import { duplicateFromEditor, trashWithUndo } from '@/features/boards/boardActions';
import { entry } from '@/features/commands/menus';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { t } from '@/lib/i18n';
import { db } from '@/storage/db';
import { patchBoard, redo, undo, useEditor } from '@/stores/editor';
import { openDialog, useUi } from '@/stores/ui';
import { SaveIndicator } from './SaveIndicator';

export function TopBar() {
  const board = useEditor((s) => s.board)!;
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const inspector = useUi((s) => s.inspectorOpen);
  const [renaming, setRenaming] = useState(false);
  const folder = useLiveQuery(() => (board.folderId ? db.folders.get(board.folderId) : undefined), [board.folderId]);

  const phone = useMediaQuery('(max-width: 639px)');
  const favoriteLabel = board.favorite ? t('Remove from favorites') : t('Add to favorites');
  const toggleFavorite = () => patchBoard({ favorite: !board.favorite }, true);

  const more = (): MenuEntry[] => [
    // Buttons that do not fit in a phone's top bar.
    ...(phone
      ? [
          entry('board.export'),
          { label: favoriteLabel, icon: Star, onSelect: toggleFavorite },
          { label: t('Search commands'), icon: Command, onSelect: () => useUi.setState({ paletteOpen: true }) },
          { type: 'separator' as const },
        ]
      : []),
    entry('edit.find'),
    entry('view.fit'),
    ...(phone ? [] : [entry('view.minimap')]),
    { type: 'separator' },
    entry('board.versions'),
    entry('board.template'),
    { label: t('Duplicate board'), icon: CopyPlus, onSelect: () => void duplicateFromEditor(board) },
    { type: 'separator' },
    { label: t('Keyboard shortcuts'), icon: Keyboard, shortcut: '?', onSelect: () => openDialog({ kind: 'shortcuts' }) },
    { label: t('Settings'), icon: Settings, shortcut: 'Mod+,', onSelect: () => openDialog({ kind: 'settings' }) },
    { type: 'separator' },
    {
      label: t('Move to trash'),
      icon: Trash2,
      danger: true,
      onSelect: () => {
        navigate({ page: 'home' });
        void trashWithUndo([board]);
      },
    },
  ];

  return (
    <header
      data-overlay-ui
      className="absolute inset-x-0 top-0 z-30 flex h-[calc(52px+env(safe-area-inset-top))] items-center gap-2 border-b border-[var(--material-line)] bg-[var(--material)] px-2 pt-[env(safe-area-inset-top)] backdrop-blur-xl"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <IconButton icon={ChevronLeft} label={t('Back to boards')} iconSize={19} onClick={() => navigate({ page: 'home' })} />
        <span className="mx-1 size-2.5 shrink-0 rounded-full" style={{ background: cssColor(board.color) }} aria-hidden />
        {renaming ? (
          <InlineText
            value={board.name}
            label={t('Board name')}
            className="field h-7 w-60 min-w-0 px-2 text-body font-semibold"
            onCommit={(name) => {
              patchBoard({ name });
              setRenaming(false);
            }}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <Tooltip label={t('Rename')}>
            <button
              type="button"
              className="tight min-w-0 truncate rounded-sm px-1.5 py-1 text-body font-semibold hover:bg-hover"
              onClick={() => setRenaming(true)}
            >
              {board.name}
            </button>
          </Tooltip>
        )}
        <IconButton
          icon={Star}
          size={28}
          iconSize={15}
          filled={board.favorite}
          className={`max-sm:hidden ${board.favorite ? 'text-warning!' : ''}`}
          aria-pressed={board.favorite}
          label={favoriteLabel}
          onClick={toggleFavorite}
        />
        <span className="ml-1.5">
          <SaveIndicator />
        </span>
      </div>

      {folder && (
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-sm px-2 py-1 text-label font-medium text-ink-2 hover:bg-hover hover:text-ink max-lg:hidden"
          onClick={() => navigate({ page: 'folder', id: folder.id })}
        >
          <FolderIcon size={14} aria-hidden />
          {folder.name}
        </button>
      )}

      <div className="flex flex-1 items-center justify-end gap-0.5">
        <IconButton icon={Undo2} label={t('Undo')} shortcut="Mod+Z" disabled={!canUndo} onClick={undo} />
        <IconButton icon={Redo2} label={t('Redo')} shortcut="Mod+Shift+Z" disabled={!canRedo} onClick={redo} />
        <span className="mx-1.5 h-5 w-px bg-line max-sm:hidden" aria-hidden />
        <IconButton icon={Search} label={t('Search commands')} shortcut="Mod+K" className="max-sm:hidden" onClick={() => useUi.setState({ paletteOpen: true })} />
        <IconButton icon={Share} label={t('Export')} shortcut="Mod+E" className="max-sm:hidden" onClick={() => openDialog({ kind: 'export' })} />
        <IconButton
          icon={SlidersHorizontal}
          label={t('Board settings')}
          active={inspector}
          aria-pressed={inspector}
          onClick={() => useUi.setState({ inspectorOpen: !inspector })}
        />
        <Menu align="end" items={more} trigger={<IconButton icon={Ellipsis} label={t('More')} tooltip={false} />} />
      </div>
    </header>
  );
}
