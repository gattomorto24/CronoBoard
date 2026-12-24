import { useLiveQuery } from 'dexie-react-hooks';
import {
  Briefcase,
  ChevronsUpDown,
  Clock,
  Folder as FolderIcon,
  GraduationCap,
  HardDrive,
  House,
  Keyboard,
  Layers,
  LayoutTemplate,
  Import,
  LibraryBig,
  PanelLeftClose,
  Pencil,
  Plus,
  Settings,
  Star,
  Trash2,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { navigate, routeHash, type Route } from '@/app/router';
import { LogoMark } from '@/components/layout/Logo';
import { IconButton } from '@/components/ui/Button';
import { ContextMenuArea, Menu, type MenuEntry } from '@/components/ui/Menu';
import { moveToFolder, promptNewFolder, promptRenameFolder, removeFolder, trashWithUndo } from '@/features/boards/boardActions';
import { formatBytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { clamp } from '@/lib/math';
import { updateBoard, WORKSPACE_ID } from '@/storage/boards';
import { db } from '@/storage/db';
import { renameWorkspace, reorderFolders } from '@/storage/folders';
import { storageUsage } from '@/storage/quota';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { askText, openDialog, useUi } from '@/stores/ui';
import type { Board, Folder } from '@/types/model';
import { BOARD_MIME, FOLDER_MIME } from './drag';

const FOLDER_ICONS: Record<Folder['icon'], LucideIcon> = { folder: FolderIcon, user: User, school: GraduationCap, briefcase: Briefcase, layers: Layers };

interface RowProps {
  route: Route;
  current: Route;
  icon: LucideIcon;
  label: string;
  count?: number | undefined;
  onDropBoard?: (board: Board) => void;
  onNavigate: () => void;
}

function NavRow({ route, current, icon: Icon, label, count, onDropBoard, onNavigate }: RowProps) {
  const [over, setOver] = useState(false);
  const active = route.page === current.page && ('id' in route ? 'id' in current && route.id === current.id : true);
  return (
    <a
      href={routeHash(route)}
      className="nav-row"
      aria-current={active ? 'page' : undefined}
      data-drop={over}
      draggable={false}
      onClick={onNavigate}
      onDragOver={(e) => {
        if (!onDropBoard || !e.dataTransfer.types.includes(BOARD_MIME)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const id = e.dataTransfer.getData(BOARD_MIME);
        if (!id || !onDropBoard) return;
        e.preventDefault();
        void db.boards.get(id).then((board) => board && onDropBoard(board));
      }}
    >
      <Icon size={16} strokeWidth={1.8} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {!!count && <span className="tnum text-label font-normal text-ink-3">{count}</span>}
    </a>
  );
}

/** Where a dragged folder would land: before or after a row. */
type DropMark = { id: string; after: boolean } | null;

function Collections({ boards, folders, current, onNavigate }: { boards: Board[]; folders: Folder[]; current: Route; onNavigate: () => void }) {
  const [mark, setMark] = useState<DropMark>(null);
  const drop = (dragged: string) => {
    if (!mark || dragged === mark.id) return;
    const ids = folders.map((f) => f.id).filter((id) => id !== dragged);
    ids.splice(ids.indexOf(mark.id) + (mark.after ? 1 : 0), 0, dragged);
    void reorderFolders(ids);
  };
  return (
    <section className="mt-5">
      <header className="mb-1 flex h-6 items-center justify-between pr-0.5 pl-2">
        <h2 className="text-label font-medium text-ink-3">{t('Collections')}</h2>
        <IconButton icon={Plus} label={t('New folder')} size={24} iconSize={14} onClick={() => void promptNewFolder().then((f) => f && navigate({ page: 'folder', id: f.id }))} />
      </header>
      <ul className="flex flex-col gap-px">
        {folders.map((folder, index) => {
          const inside = boards.filter((b) => b.folderId === folder.id && !b.trashedAt).length;
          const move = (step: number) => {
            const ids = folders.map((f) => f.id);
            ids.splice(index + step, 0, ...ids.splice(index, 1));
            void reorderFolders(ids);
          };
          const menu = (): MenuEntry[] => [
            { label: t('Rename'), icon: Pencil, onSelect: () => void promptRenameFolder(folder) },
            { label: t('Move up'), disabled: index === 0, onSelect: () => move(-1) },
            { label: t('Move down'), disabled: index === folders.length - 1, onSelect: () => move(1) },
            { type: 'separator' },
            { label: t('Delete folder'), icon: Trash2, danger: true, onSelect: () => void removeFolder(folder, inside, current.page === 'folder' ? current.id : null) },
          ];
          return (
            <ContextMenuArea key={folder.id} items={menu}>
              <li
                className="relative"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(FOLDER_MIME, folder.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes(FOLDER_MIME)) return;
                  e.preventDefault();
                  const box = e.currentTarget.getBoundingClientRect();
                  const after = e.clientY > box.top + box.height / 2;
                  if (mark?.id !== folder.id || mark.after !== after) setMark({ id: folder.id, after });
                }}
                onDragLeave={() => setMark(null)}
                onDragEnd={() => setMark(null)}
                onDrop={(e) => {
                  const dragged = e.dataTransfer.getData(FOLDER_MIME);
                  if (dragged) {
                    e.preventDefault();
                    drop(dragged);
                  }
                  setMark(null);
                }}
              >
                <NavRow
                  route={{ page: 'folder', id: folder.id }}
                  current={current}
                  icon={FOLDER_ICONS[folder.icon]}
                  label={folder.name}
                  count={inside}
                  onDropBoard={(board) => void moveToFolder(board, folder)}
                  onNavigate={onNavigate}
                />
                {mark?.id === folder.id && <span className={`absolute inset-x-1 h-0.5 rounded-full bg-accent ${mark.after ? '-bottom-px' : '-top-px'}`} aria-hidden />}
              </li>
            </ContextMenuArea>
          );
        })}
      </ul>
      {!folders.length && <p className="px-2 py-1 text-label text-ink-3">{t('Folders keep related boards together.')}</p>}
    </section>
  );
}

function LocalStatus() {
  const [used, setUsed] = useState<number | null>(null);
  const boards = useLiveQuery(() => db.boards.count(), []);
  useEffect(() => {
    let alive = true;
    void storageUsage().then((u) => alive && u && setUsed(u.used));
    return () => {
      alive = false;
    };
  }, [boards]);
  return (
    <button
      type="button"
      className="nav-row font-normal!"
      title={t('Your boards never leave this device. Open storage settings.')}
      onClick={() => openDialog({ kind: 'settings', section: 'storage' })}
    >
      <HardDrive size={16} strokeWidth={1.8} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{t('Saved on this device')}</span>
      {used !== null && <span className="tnum text-caption text-ink-3">{formatBytes(used)}</span>}
    </button>
  );
}

export function SidebarContent({ boards, folders, current, collapse }: { boards: Board[]; folders: Folder[]; current: Route; collapse?: ReactNode }) {
  const workspace = useLiveQuery(() => db.workspaces.get(WORKSPACE_ID), []);
  const close = () => useUi.setState({ sidebarDrawer: false });
  const row = (route: Route, icon: LucideIcon, label: string, extra: Partial<RowProps> = {}) => <NavRow route={route} current={current} icon={icon} label={label} onNavigate={close} {...extra} />;
  const rename = async () => {
    const name = await askText({ title: t('Rename workspace'), label: t('Name'), value: workspace?.name ?? '', confirmLabel: t('Rename') });
    if (name) await renameWorkspace(name);
  };
  return (
    <div className="flex h-full flex-col px-2.5 pt-[calc(10px+env(safe-area-inset-top))] pb-[calc(8px+env(safe-area-inset-bottom))]">
      <header className="mb-3 flex items-center gap-1">
        <Menu
          items={[
            { label: t('Rename workspace'), icon: Pencil, onSelect: () => void rename() },
            { label: t('Import & Export'), icon: Import, onSelect: () => navigate({ page: 'transfer' }) },
            { type: 'separator' },
            { label: t('Settings'), icon: Settings, shortcut: 'Mod+,', onSelect: () => openDialog({ kind: 'settings' }) },
          ]}
          trigger={
            <button type="button" className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-control px-1.5 text-left hover:bg-hover data-[state=open]:bg-hover">
              <LogoMark size={24} />
              <span className="tight min-w-0 flex-1 truncate text-body font-semibold">{workspace?.name ?? 'CronoBoard'}</span>
              <span className="sr-only">{t('Workspace menu')}</span>
              <ChevronsUpDown size={14} className="text-ink-3" aria-hidden />
            </button>
          }
        />
        {collapse}
      </header>
      <nav className="min-h-0 flex-1 overflow-y-auto" aria-label={t('Main')}>
        <div className="flex flex-col gap-px">
          {row({ page: 'home' }, House, t('Home'))}
          {row({ page: 'all' }, LibraryBig, t('All Boards'), { count: boards.filter((b) => !b.trashedAt).length })}
          {row({ page: 'recent' }, Clock, t('Recent'))}
          {row({ page: 'favorites' }, Star, t('Favorites'), { onDropBoard: (b) => void updateBoard(b.id, { favorite: true }) })}
          {row({ page: 'templates' }, LayoutTemplate, t('Templates'))}
          {row({ page: 'trash' }, Trash2, t('Trash'), { count: boards.filter((b) => b.trashedAt).length, onDropBoard: (b) => void trashWithUndo([b]) })}
        </div>
        <Collections boards={boards} folders={folders} current={current} onNavigate={close} />
      </nav>
      <footer className="mt-2 flex flex-col gap-px border-t border-line pt-2">
        <button type="button" className="nav-row" onClick={() => openDialog({ kind: 'settings' })}>
          <Settings size={16} strokeWidth={1.8} aria-hidden />
          {t('Settings')}
        </button>
        <button type="button" className="nav-row" onClick={() => openDialog({ kind: 'shortcuts' })}>
          <Keyboard size={16} strokeWidth={1.8} aria-hidden />
          {t('Help & Shortcuts')}
        </button>
        <LocalStatus />
        <p className="px-2 pt-1.5 text-caption text-ink-3">CronoBoard {__APP_VERSION__}</p>
      </footer>
    </div>
  );
}

const MIN = 200;
const MAX = 360;

export function Sidebar(props: { boards: Board[]; folders: Folder[]; current: Route }) {
  const saved = usePreferences((s) => s.sidebarWidth);
  const collapsed = usePreferences((s) => s.sidebarCollapsed);
  const [live, setLive] = useState<number | null>(null);
  const start = useRef<{ x: number; width: number } | null>(null);
  const width = live ?? saved;
  return (
    <aside
      className="relative h-full shrink-0 overflow-hidden border-line bg-surface max-md:hidden"
      style={{ width: collapsed ? 0 : width, borderRightWidth: collapsed ? 0 : 1, transition: live === null ? 'width 230ms var(--ease-out)' : undefined }}
      inert={collapsed}
    >
      <div className="h-full" style={{ width }}>
        <SidebarContent
          {...props}
          collapse={<IconButton icon={PanelLeftClose} label={t('Hide sidebar')} size={30} iconSize={16} onClick={() => setPreferences({ sidebarCollapsed: true })} />}
        />
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t('Resize sidebar')}
        aria-valuenow={width}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        tabIndex={0}
        className="absolute inset-y-0 right-0 z-10 w-1.5 cursor-col-resize touch-none transition-colors hover:bg-accent/30 focus-visible:bg-accent/50 focus-visible:outline-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, width: saved };
          setLive(saved);
        }}
        onPointerMove={(e) => start.current && setLive(clamp(start.current.width + e.clientX - start.current.x, MIN, MAX))}
        onPointerUp={() => {
          if (live !== null) setPreferences({ sidebarWidth: live });
          start.current = null;
          setLive(null);
        }}
        onDoubleClick={() => setPreferences({ sidebarWidth: 240 })}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
          if (step) setPreferences({ sidebarWidth: clamp(saved + step, MIN, MAX) });
        }}
      />
    </aside>
  );
}
