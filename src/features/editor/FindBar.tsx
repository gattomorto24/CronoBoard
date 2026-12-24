import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import { revealElements } from '@/features/commands/actions';
import { elementText } from '@/features/elements/describe';
import { t } from '@/lib/i18n';
import { select, useEditor } from '@/stores/editor';
import { useUi } from '@/stores/ui';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const close = () => {
  useUi.setState({ findOpen: false });
  document.querySelector<HTMLElement>('.board-canvas')?.focus();
};

/** Ctrl/⌘ + F: steps through elements whose text contains the query. */
function Bar() {
  const elements = useEditor((s) => s.elements);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const matches = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return [];
    return Object.values(elements)
      .filter((el) => fold(elementText(el)).includes(q))
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((el) => el.id);
  }, [elements, query]);
  const current = matches.length ? index % matches.length : 0;
  const key = matches[current];
  useEffect(() => {
    if (!key) return;
    select([key]);
    revealElements([key]);
  }, [key]);
  const step = (d: number) => matches.length && setIndex((current + d + matches.length) % matches.length);
  return (
    <div
      data-overlay-ui
      data-state="open"
      className="material anim-pop absolute top-[calc(62px+env(safe-area-inset-top))] left-1/2 z-30 flex w-[min(380px,calc(100vw-24px))] -translate-x-1/2 items-center gap-1 rounded-menu p-1.5 pl-3"
      role="search"
    >
      <Search size={15} className="text-ink-2" aria-hidden />
      <input
        autoFocus
        className="min-w-0 flex-1 bg-transparent px-1.5 text-small outline-none"
        placeholder={t('Find on this board')}
        aria-label={t('Find on this board')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') step(e.shiftKey ? -1 : 1);
          if (e.key === 'Escape') close();
        }}
      />
      {query.trim() && (
        <span className="tnum px-1 text-label text-ink-2" role="status">
          {matches.length ? `${current + 1}/${matches.length}` : t('No results')}
        </span>
      )}
      <IconButton icon={ChevronUp} size={28} iconSize={16} tooltip={false} label={t('Previous result')} disabled={matches.length < 2} onClick={() => step(-1)} />
      <IconButton icon={ChevronDown} size={28} iconSize={16} tooltip={false} label={t('Next result')} disabled={matches.length < 2} onClick={() => step(1)} />
      <IconButton icon={X} size={28} iconSize={15} tooltip={false} label={t('Close')} onClick={close} />
    </div>
  );
}

export function FindBar() {
  const open = useUi((s) => s.findOpen);
  return open ? <Bar /> : null;
}
