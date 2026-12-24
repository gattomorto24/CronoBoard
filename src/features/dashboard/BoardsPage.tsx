import { ArrowDownWideNarrow, DatabaseBackup, FolderOpen, LayoutGrid, LayoutTemplate, List, ListFilter, Plus, Search, Star, Trash2, X, type LucideIcon } from 'lucide-react';
import { createElement, useMemo, useState, type ReactNode } from 'react';
import { navigate, type Route } from '@/app/router';
import { CanvasVignette } from '@/components/CanvasVignette';
import { Button, IconButton } from '@/components/ui/Button';
import { Menu, type MenuEntry } from '@/components/ui/Menu';
import { Segmented } from '@/components/ui/Segmented';
import { BOARD_COLORS, cssColor } from '@/design-system/tokens';
import { deleteForever, newBoard } from '@/features/boards/boardActions';
import { t, tn } from '@/lib/i18n';
import { setPreferences, usePreferences } from '@/stores/preferences';
import type { Board, BoardColor, BoardSort, Folder } from '@/types/model';
import { BoardCard, BoardRow, RecentTile } from './BoardItem';
import { PageHeader } from './Dashboard';
import { filterBoards, sortBoards, useContentSearch } from './useBoards';

type ListRoute = Exclude<Route, { page: 'board' | 'templates' | 'transfer' }>;

const WEEK = 7 * 24 * 60 * 60_000;

function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto mt-[12vh] max-w-xs text-center">
      <Icon size={26} strokeWidth={1.5} className="mx-auto mb-3.5 text-ink-3" aria-hidden />
      <h2 className="tight text-body font-semibold">{title}</h2>
      <p className="mt-1 text-small text-ink-2">{text}</p>
      {children && <div className="mt-4 flex justify-center">{children}</div>}
    </div>
  );
}

const FirstBoard = () => (
  <div className="mt-[7vh] flex flex-col items-center text-center">
    <CanvasVignette className="max-sm:scale-[0.82]" />
    <h2 className="tighter mt-8 text-section font-semibold">{t('Your ideas start here.')}</h2>
    <p className="mt-1.5 max-w-xs text-body text-ink-2">{t('Create your first board and give your ideas a space to grow.')}</p>
    <div className="mt-5 flex gap-2">
      <Button variant="primary" icon={Plus} onClick={() => void newBoard()}>
        {t('Create a board')}
      </Button>
      <Button icon={LayoutTemplate} onClick={() => navigate({ page: 'templates' })}>
        {t('Browse templates')}
      </Button>
    </div>
  </div>
);

/** Browser data can be cleared by the user or by cleaning tools, so real work deserves a copy elsewhere. */
function BackupReminder({ boards }: { boards: Board[] }) {
  const last = usePreferences((s) => s.lastBackupAt);
  const after = usePreferences((s) => s.backupReminderAfter);
  const [now] = useState(() => Date.now());
  const real = boards.filter((b) => !b.trashedAt && b.elementCount > 0);
  const oldest = Math.min(...real.map((b) => b.createdAt));
  const due = real.length > 2 && now - (last ?? oldest) > 2 * WEEK && real.some((b) => b.updatedAt > (last ?? 0)) && now > (after ?? 0);
  if (!due) return null;
  return (
    <aside className="mt-6 flex items-center gap-3 rounded-card border border-line bg-surface py-2.5 pr-2 pl-4 max-sm:flex-wrap">
      <DatabaseBackup size={18} strokeWidth={1.7} className="text-ink-2" aria-hidden />
      <p className="min-w-0 flex-1 text-small max-sm:min-w-[70%]">
        <strong className="font-semibold">{t('Time for a backup.')}</strong> <span className="text-ink-2">{t('Your boards live only in this browser. A copy in a safe place protects them.')}</span>
      </p>
      <Button onClick={() => navigate({ page: 'transfer' })}>{t('Back up…')}</Button>
      <IconButton icon={X} label={t('Remind me later')} size={28} iconSize={15} onClick={() => setPreferences({ backupReminderAfter: Date.now() + WEEK })} />
    </aside>
  );
}

function titleOf(route: ListRoute, folders: Folder[]): string {
  switch (route.page) {
    case 'all':
      return t('All Boards');
    case 'recent':
      return t('Recent');
    case 'favorites':
      return t('Favorites');
    case 'trash':
      return t('Trash');
    case 'folder':
      return folders.find((f) => f.id === route.id)?.name ?? t('Folder');
    default:
      return t('Home');
  }
}

export function BoardsPage({ route, boards, folders }: { route: ListRoute; boards: Board[]; folders: Folder[] }) {
  const [query, setQuery] = useState('');
  const [colors, setColors] = useState<BoardColor[]>([]);
  const [starred, setStarred] = useState(false);
  const view = usePreferences((s) => s.boardView);
  const sort = usePreferences((s) => s.boardSort);
  const hits = useContentSearch(route.page === 'trash' ? '' : query);
  const { page } = route;
  const folderId = page === 'folder' ? route.id : null;

  const scope = useMemo(() => {
    const list = boards.filter((b) => {
      if (page === 'trash') return !!b.trashedAt;
      if (b.trashedAt) return false;
      if (page === 'favorites') return b.favorite;
      if (page === 'recent') return !!b.openedAt;
      if (page === 'folder') return b.folderId === folderId;
      return true;
    });
    if (page === 'recent') return list.sort((a, b) => b.openedAt! - a.openedAt!).slice(0, 30);
    if (page === 'trash') return list.sort((a, b) => b.trashedAt! - a.trashedAt!);
    return sortBoards(list, sort);
  }, [boards, page, folderId, sort]);

  const filtered = useMemo(() => {
    const list = scope.filter((b) => (!colors.length || colors.includes(b.color)) && (!starred || b.favorite));
    return filterBoards(list, query, hits);
  }, [scope, colors, starred, query, hits]);

  const recent = useMemo(
    () => (page === 'home' ? boards.filter((b) => !b.trashedAt && b.openedAt).sort((a, b) => b.openedAt! - a.openedAt!).slice(0, 4) : []),
    [boards, page],
  );
  const searching = !!query.trim();
  const filtering = colors.length > 0 || starred;
  const sorts: Record<BoardSort, string> = { updated: t('Last modified'), created: t('Date created'), name: t('Name') };
  const colorNames: Record<BoardColor, string> = { blue: t('Blue'), teal: t('Teal'), green: t('Green'), yellow: t('Yellow'), orange: t('Orange'), red: t('Red'), pink: t('Pink'), gray: t('Gray') };

  const filterMenu = (): MenuEntry[] => [
    { label: t('Only favorites'), checked: starred, onSelect: () => setStarred(!starred) },
    { type: 'separator' },
    { type: 'label', label: t('Colour') },
    ...BOARD_COLORS.map(
      (c): MenuEntry => ({
        label: colorNames[c],
        leading: createElement('span', { className: 'mx-px size-3 rounded-full', style: { background: cssColor(c) } }),
        checked: colors.includes(c),
        onSelect: () => setColors((all) => (all.includes(c) ? all.filter((x) => x !== c) : [...all, c])),
      }),
    ),
    ...(filtering
      ? ([
          { type: 'separator' },
          {
            label: t('Clear filters'),
            onSelect: () => {
              setColors([]);
              setStarred(false);
            },
          },
        ] satisfies MenuEntry[])
      : []),
  ];

  const everything = boards.some((b) => !b.trashedAt);
  const create = () => void newBoard(folderId ? { folderId } : {});

  const list = (
    <>
      {view === 'grid' ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(248px,1fr))] gap-x-5 gap-y-7 max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:gap-y-5">
          {filtered.map(({ board, hit }) => (
            <BoardCard key={board.id} board={board} folders={folders} hit={hit} />
          ))}
        </ul>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {filtered.map(({ board, hit }) => (
            <BoardRow key={board.id} board={board} folders={folders} hit={hit} />
          ))}
        </ul>
      )}
    </>
  );

  let empty: ReactNode = null;
  if (!filtered.length) {
    if (searching) empty = <Empty icon={Search} title={t('Nothing found')} text={t('No board name or content matches “{query}”.', { query: query.trim() })} />;
    else if (filtering && scope.length)
      empty = (
        <Empty icon={ListFilter} title={t('No boards match these filters')} text={t('Try fewer filters.')}>
          <Button
            onClick={() => {
              setColors([]);
              setStarred(false);
            }}
          >
            {t('Clear filters')}
          </Button>
        </Empty>
      );
    else if (page === 'trash') empty = <Empty icon={Trash2} title={t('Trash is empty')} text={t('Deleted boards wait here until you remove them for good.')} />;
    else if (page === 'favorites') empty = <Empty icon={Star} title={t('No favorites yet')} text={t('Use the star on a board to keep it within reach.')} />;
    else if (page === 'folder')
      empty = (
        <Empty icon={FolderOpen} title={t('This folder is empty')} text={t('Drag boards onto the folder in the sidebar, or start a new one here.')}>
          <Button icon={Plus} onClick={create}>
            {t('New board')}
          </Button>
        </Empty>
      );
    else empty = <FirstBoard />;
  }

  const tools = scope.length > 0 && (
    <div className="flex items-center gap-1">
      {page !== 'trash' && (
        <Menu align="end" items={filterMenu} trigger={<IconButton icon={ListFilter} label={t('Filter')} tooltip={false} active={filtering} />} />
      )}
      {page !== 'recent' && page !== 'trash' && (
        <Menu
          align="end"
          items={(Object.keys(sorts) as BoardSort[]).map((key): MenuEntry => ({ label: sorts[key], checked: sort === key, onSelect: () => setPreferences({ boardSort: key }) }))}
          trigger={
            <button type="button" className="btn btn-ghost px-2.5" aria-label={t('Sort by: {name}', { name: sorts[sort] })}>
              <ArrowDownWideNarrow size={16} strokeWidth={1.8} aria-hidden />
              <span className="max-sm:hidden">{sorts[sort]}</span>
            </button>
          }
        />
      )}
      <Segmented
        iconsOnly
        label={t('View')}
        value={view}
        options={[
          { value: 'grid', label: t('Grid'), icon: LayoutGrid },
          { value: 'list', label: t('List'), icon: List },
        ]}
        onChange={(boardView) => setPreferences({ boardView })}
        className="ml-1"
      />
    </div>
  );

  return (
    <>
      <PageHeader title={titleOf(route, folders)}>
        {(everything || page === 'trash') && (
          <label className="relative w-64 max-sm:order-last max-sm:w-full">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" aria-hidden />
            <input
              type="search"
              className="field pl-8! [&::-webkit-search-cancel-button]:hidden"
              placeholder={t('Search boards and notes')}
              aria-label={t('Search boards and notes')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            />
            {query && (
              <button type="button" className="icon-btn absolute! top-1/2 right-1 -translate-y-1/2" style={{ '--size': '24px' } as React.CSSProperties} aria-label={t('Clear search')} onClick={() => setQuery('')}>
                <X size={13} aria-hidden />
              </button>
            )}
          </label>
        )}
        {page === 'trash' ? (
          scope.length > 0 && (
            <Button variant="danger-quiet" icon={Trash2} onClick={() => void deleteForever(scope)}>
              {t('Empty trash')}
            </Button>
          )
        ) : (
          <Button variant="primary" icon={Plus} onClick={create}>
            {t('New board')}
          </Button>
        )}
      </PageHeader>

      {page === 'home' && <BackupReminder boards={boards} />}

      {recent.length > 1 && !searching && (
        <section className="mt-8">
          <h2 className="tight mb-3 text-body font-semibold">{t('Continue working')}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(248px,1fr))] gap-3.5">
            {recent.map((board) => (
              <RecentTile key={board.id} board={board} folders={folders} />
            ))}
          </ul>
        </section>
      )}

      <section className={page === 'home' ? 'mt-9' : 'mt-5'}>
        {(tools || page === 'home') && (
          <header className="mb-3 flex min-h-8 items-center justify-between gap-3">
            <h2 className={page === 'home' && !searching ? 'tight text-body font-semibold' : 'text-small text-ink-2'} role={searching ? 'status' : undefined}>
              {page === 'home' && !searching ? (everything ? t('All boards') : '') : tn(filtered.length, '{n} board', '{n} boards')}
            </h2>
            {tools}
          </header>
        )}
        {empty ?? list}
      </section>
    </>
  );
}
