import { Ellipsis, Star } from 'lucide-react';
import { memo } from 'react';
import { navigate, routeHash } from '@/app/router';
import { ContextMenuArea, Menu } from '@/components/ui/Menu';
import { cssColor } from '@/design-system/tokens';
import { formatRelative } from '@/lib/format';
import { t, tn } from '@/lib/i18n';
import { updateBoard } from '@/storage/boards';
import type { Board, Folder } from '@/types/model';
import { boardMenu } from './boardMenu';
import { startBoardDrag } from './drag';
import { Thumbnail } from './Thumbnail';
import type { ContentHit } from './useBoards';

interface Props {
  board: Board;
  folders: Folder[];
  hit?: ContentHit | undefined;
}

const href = (board: Board, hit?: ContentHit) => routeHash({ page: 'board', id: board.id, ...(hit ? { focus: hit.elementId } : {}) });

const FavoriteButton = ({ board, className = '' }: { board: Board; className?: string }) => (
  <button
    type="button"
    className={`icon-btn ${board.favorite ? 'text-warning!' : ''} ${className}`}
    style={{ '--size': '28px' } as React.CSSProperties}
    aria-pressed={board.favorite}
    aria-label={board.favorite ? t('Remove “{name}” from favorites', { name: board.name }) : t('Add “{name}” to favorites', { name: board.name })}
    onClick={() => void updateBoard(board.id, { favorite: !board.favorite })}
  >
    <Star size={15} strokeWidth={1.8} fill={board.favorite ? 'currentColor' : 'none'} aria-hidden />
  </button>
);

const MoreButton = ({ board, folders, className = '' }: Props & { className?: string }) => (
  <Menu
    align="end"
    items={() => boardMenu(board, folders)}
    trigger={
      <button type="button" className={`icon-btn ${className}`} style={{ '--size': '28px' } as React.CSSProperties} aria-label={t('Actions for “{name}”', { name: board.name })}>
        <Ellipsis size={16} aria-hidden />
      </button>
    }
  />
);

/** The link covers the whole item; buttons sit above it, so everything is reachable by keyboard. */
const CoverLink = ({ board, hit }: { board: Board; hit?: ContentHit | undefined }) =>
  board.trashedAt ? null : (
    <a
      href={href(board, hit)}
      draggable={false}
      className="absolute inset-0 z-[1] rounded-[inherit] outline-offset-3"
      aria-label={t('Open “{name}”', { name: board.name })}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate({ page: 'board', id: board.id, ...(hit ? { focus: hit.elementId } : {}) });
      }}
    />
  );

const Details = ({ board, hit }: { board: Board; hit?: ContentHit | undefined }) =>
  hit ? (
    <span className="truncate text-accent-ink">{hit.text}</span>
  ) : (
    <span className="truncate">{board.trashedAt ? t('Deleted {when}', { when: formatRelative(board.trashedAt).toLowerCase() }) : formatRelative(board.updatedAt)}</span>
  );

export const BoardCard = memo(function BoardCard({ board, folders, hit }: Props) {
  const reveal = 'opacity-0 transition-opacity duration-120 group-focus-within:opacity-100 group-hover:opacity-100 has-[[data-state=open]]:opacity-100 pointer-coarse:opacity-100';
  return (
    <ContextMenuArea items={() => boardMenu(board, folders)}>
      <li
        className="group relative rounded-card"
        draggable={!board.trashedAt}
        onDragStart={(e) => startBoardDrag(e, board.id, board.name)}
      >
        <CoverLink board={board} hit={hit} />
        <div className="relative overflow-hidden rounded-card border border-line transition-[border-color,box-shadow] duration-150 group-hover:border-line-strong group-hover:shadow-[var(--shadow-2)]">
          <Thumbnail board={board} className={`aspect-[16/10] w-full ${board.trashedAt ? 'opacity-60 grayscale' : ''}`} />
          <div className={`absolute top-2 right-2 z-[2] flex rounded-control border border-line bg-surface shadow-[var(--shadow-1)] ${reveal}`}>
            {!board.trashedAt && <FavoriteButton board={board} className="rounded-r-none!" />}
            <MoreButton board={board} folders={folders} className={board.trashedAt ? '' : 'rounded-l-none!'} />
          </div>
        </div>
        <div className="flex items-start gap-2.5 px-1 pt-2.5">
          <span className="mt-[7px] size-2 shrink-0 rounded-full" style={{ background: cssColor(board.color) }} aria-hidden />
          <div className="min-w-0 flex-1">
            <h3 className="font-[550] tight truncate text-body">{board.name}</h3>
            <p className="flex text-label text-ink-2">
              <Details board={board} hit={hit} />
            </p>
          </div>
          {board.favorite && !board.trashedAt && <Star size={13} fill="currentColor" className="mt-[5px] text-warning" aria-label={t('Favorite')} />}
        </div>
      </li>
    </ContextMenuArea>
  );
});

export const BoardRow = memo(function BoardRow({ board, folders, hit }: Props) {
  const folder = folders.find((f) => f.id === board.folderId);
  return (
    <ContextMenuArea items={() => boardMenu(board, folders)}>
      <li
        className="group relative flex items-center gap-3.5 rounded-control px-2 py-2 transition-colors duration-120 hover:bg-hover"
        draggable={!board.trashedAt}
        onDragStart={(e) => startBoardDrag(e, board.id, board.name)}
      >
        <CoverLink board={board} hit={hit} />
        <Thumbnail board={board} className="h-11 w-[70px] shrink-0 rounded-sm border border-line" />
        <div className="min-w-0 flex-1">
          <h3 className="font-[550] tight flex items-center gap-2 text-body">
            <span className="truncate">{board.name}</span>
            <span className="size-2 shrink-0 rounded-full" style={{ background: cssColor(board.color) }} aria-hidden />
          </h3>
          <p className="flex text-label text-ink-2 md:hidden">
            <Details board={board} hit={hit} />
          </p>
          {hit && <p className="truncate text-label text-accent-ink max-md:hidden">{hit.text}</p>}
        </div>
        <span className="w-32 truncate text-label text-ink-2 max-lg:hidden">{folder?.name ?? '–'}</span>
        <span className="tnum w-24 text-label text-ink-2 max-lg:hidden">{tn(board.elementCount, '{n} element', '{n} elements')}</span>
        <span className="w-28 truncate text-label text-ink-2 max-md:hidden">
          <Details board={board} />
        </span>
        <div className="relative z-[2] flex">
          {!board.trashedAt && <FavoriteButton board={board} className={board.favorite ? '' : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100'} />}
          <MoreButton board={board} folders={folders} />
        </div>
      </li>
    </ContextMenuArea>
  );
});

/** Small tiles for the boards opened last. */
export const RecentTile = memo(function RecentTile({ board, folders }: Props) {
  return (
    <ContextMenuArea items={() => boardMenu(board, folders)}>
      <li
        className="group relative flex items-center gap-3 rounded-card border border-line bg-surface p-2 pr-3 transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-[var(--shadow-2)]"
        draggable
        onDragStart={(e) => startBoardDrag(e, board.id, board.name)}
      >
        <CoverLink board={board} />
        <Thumbnail board={board} className="h-[52px] w-[83px] shrink-0 rounded-[9px] border border-line" />
        <div className="min-w-0">
          <h3 className="font-[550] tight truncate text-body">{board.name}</h3>
          <p className="truncate text-label text-ink-2">{t('Opened {when}', { when: formatRelative(board.openedAt ?? board.updatedAt).toLowerCase() })}</p>
        </div>
      </li>
    </ContextMenuArea>
  );
});
