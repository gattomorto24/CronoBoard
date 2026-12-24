import {
  Clock,
  Contrast,
  FileText,
  House,
  Import,
  Keyboard,
  LayoutTemplate,
  Moon,
  Plus,
  Search,
  Settings,
  Star,
  StickyNote,
  Sun,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { navigate, useRoute, type Route } from '@/app/router';
import { Kbd } from '@/components/ui/Kbd';
import { newBoard } from '@/features/boards/boardActions';
import { COMMANDS, isEnabled } from '@/features/commands/registry';
import { useBoards, useContentSearch } from '@/features/dashboard/useBoards';
import { startFromTemplate } from '@/features/templates/actions';
import { builtInTemplates } from '@/features/templates/library';
import { fuzzyMatch } from '@/lib/fuzzy';
import { formatRelative } from '@/lib/format';
import { t } from '@/lib/i18n';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { openDialog, useUi } from '@/stores/ui';

interface Item {
  id: string;
  group: string;
  title: string;
  icon: LucideIcon;
  keywords?: string;
  meta?: string;
  shortcut?: string;
  run: () => void;
}

const close = () => useUi.setState({ paletteOpen: false });
const go = (route: Route) => () => navigate(route);

function appItems(): Item[] {
  const group = t('Application');
  const { theme } = usePreferences.getState();
  return [
    { id: 'new', group, title: t('New board'), icon: Plus, keywords: 'create', run: () => void newBoard() },
    { id: 'home', group, title: t('Go to Home'), icon: House, run: go({ page: 'home' }) },
    { id: 'favorites', group, title: t('Go to Favorites'), icon: Star, run: go({ page: 'favorites' }) },
    { id: 'templates', group, title: t('Browse templates'), icon: LayoutTemplate, run: go({ page: 'templates' }) },
    { id: 'trash', group, title: t('Go to Trash'), icon: Trash2, run: go({ page: 'trash' }) },
    { id: 'transfer', group, title: t('Import, back up or restore'), icon: Import, keywords: 'export backup cronoboard', run: go({ page: 'transfer' }) },
    ...(theme === 'light' ? [] : [{ id: 'light', group, title: t('Use light theme'), icon: Sun, keywords: 'appearance', run: () => setPreferences({ theme: 'light' }) }]),
    ...(theme === 'dark' ? [] : [{ id: 'dark', group, title: t('Use dark theme'), icon: Moon, keywords: 'appearance night', run: () => setPreferences({ theme: 'dark' }) }]),
    ...(theme === 'system' ? [] : [{ id: 'system', group, title: t('Match system theme'), icon: Contrast, keywords: 'appearance', run: () => setPreferences({ theme: 'system' }) }]),
    { id: 'settings', group, title: t('Settings'), icon: Settings, shortcut: 'Mod+,', keywords: 'preferences language storage', run: () => openDialog({ kind: 'settings' }) },
    { id: 'shortcuts', group, title: t('Keyboard shortcuts'), icon: Keyboard, shortcut: '?', keywords: 'help keys', run: () => openDialog({ kind: 'shortcuts' }) },
  ];
}

/** Bold where the query matched. */
function Marked({ text, query }: { text: string; query: string }): ReactNode {
  const positions = new Set(query.trim() ? (fuzzyMatch(query, text)?.positions ?? []) : []);
  if (!positions.size) return text;
  const parts: ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const hit = positions.has(i);
    let j = i;
    while (j < text.length && positions.has(j) === hit) j++;
    parts.push(hit ? <b key={i} className="font-semibold text-accent-ink">{text.slice(i, j)}</b> : text.slice(i, j));
    i = j;
  }
  return parts;
}

export default function CommandPalette() {
  const route = useRoute();
  const boardId = route.page === 'board' ? route.id : null;
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const boards = useBoards();
  const hits = useContentSearch(query);

  const groups = useMemo(() => {
    const q = query.trim();
    const live = (boards ?? []).filter((b) => !b.trashedAt && b.id !== boardId);
    const boardItem = (b: (typeof live)[number], group: string): Item => ({
      id: `board.${b.id}`,
      group,
      title: b.name,
      icon: FileText,
      meta: formatRelative(b.updatedAt),
      run: go({ page: 'board', id: b.id }),
    });
    const editor: Item[] = boardId
      ? COMMANDS.filter(isEnabled).map((c) => ({
          id: c.id,
          group: t(c.group === 'Tools' ? 'Insert' : c.group),
          title: t(c.title),
          icon: c.icon,
          run: c.run,
          keywords: `${c.keywords ?? ''} ${c.title}`,
          ...(c.shortcut ? { shortcut: c.shortcut } : {}),
        }))
      : [];

    if (!q) {
      const recent = live.filter((b) => b.openedAt).sort((a, b) => b.openedAt! - a.openedAt!);
      const items = [
        ...recent.slice(0, 5).map((b) => ({ ...boardItem(b, t('Recent boards')), icon: Clock })),
        ...editor.filter((i) => ['tool.sticky', 'tool.text', 'shape.rectangle', 'tool.connector', 'insert.image', 'board.export', 'view.fit'].includes(i.id)).map((i) => ({ ...i, group: t('This board') })),
        ...appItems(),
      ];
      return groupItems(items);
    }

    const templates = builtInTemplates()
      .filter((x) => x.elements.length)
      .map((x): Item => ({ id: x.id, group: t('Templates'), title: x.name, icon: LayoutTemplate, meta: t('New board from template'), run: () => void startFromTemplate(x) }));

    const ranked = [...live.map((b) => boardItem(b, t('Boards'))), ...editor, ...appItems(), ...templates]
      .flatMap((item) => {
        const title = fuzzyMatch(q, item.title);
        const extra = title ? null : item.keywords && fuzzyMatch(q, item.keywords);
        // Loose subsequence matches on long names are noise: keep whole words and tight ones.
        const score = title ? title.score : extra && extra.score >= 100 ? extra.score - 60 : 0;
        return score > 12 ? [{ item, score }] : [];
      })
      .sort((a, b) => b.score - a.score);
    const perGroup = new Map<string, number>();
    const items = ranked.flatMap(({ item }) => {
      const n = (perGroup.get(item.group) ?? 0) + 1;
      perGroup.set(item.group, n);
      return n <= 6 ? [item] : [];
    });
    const names = new Map((boards ?? []).map((b) => [b.id, b.name]));
    const notes = (hits ?? []).slice(0, 8).map(
      (hit): Item => ({
        id: `note.${hit.elementId}`,
        group: t('Notes and content'),
        title: hit.text,
        icon: StickyNote,
        meta: names.get(hit.boardId) ?? '',
        run: go({ page: 'board', id: hit.boardId, focus: hit.elementId }),
      }),
    );
    return groupItems([...items, ...notes]);
  }, [query, boards, boardId, hits]);

  const flat = groups.flatMap((g) => g.items);
  const active = Math.min(index, Math.max(0, flat.length - 1));
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, flat.length]);

  const choose = (item: Item | undefined) => {
    if (!item) return;
    close();
    // After the palette has given focus back, so tools and dialogs start clean.
    requestAnimationFrame(item.run);
  };

  let n = -1;
  return (
    <D.Root open onOpenChange={(open) => !open && close()}>
      <D.Portal>
        <D.Overlay className="scrim anim-fade" />
        <D.Content
          className="material anim-pop fixed top-[14vh] left-1/2 z-[61] flex max-h-[min(480px,72vh)] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 flex-col overflow-hidden rounded-dialog shadow-[var(--shadow-4)] outline-none max-sm:top-3"
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
              e.preventDefault();
              setIndex((active + 1) % Math.max(1, flat.length));
            } else if (e.key === 'ArrowUp' || e.key === 'Tab') {
              e.preventDefault();
              setIndex((active - 1 + flat.length) % Math.max(1, flat.length));
            } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              choose(flat[active]);
            }
          }}
        >
          <D.Title className="sr-only">{t('Command palette')}</D.Title>
          <div className="flex items-center gap-3 border-b border-[var(--material-line)] px-4">
            <Search size={17} className="text-ink-3" aria-hidden />
            <input
              autoFocus
              className="h-13 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
              placeholder={boardId ? t('Search boards, notes and actions') : t('Search boards, notes and commands')}
              role="combobox"
              aria-expanded
              aria-controls="palette-list"
              aria-activedescendant={flat.length ? `palette-${active}` : undefined}
              aria-label={t('Search or run a command')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
            />
            <span className="max-sm:hidden">
              <Kbd keys="Escape" boxed />
            </span>
          </div>
          <div ref={list} id="palette-list" role="listbox" aria-label={t('Results')} className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {groups.map((group) => (
              <div key={group.title} role="group" aria-label={group.title}>
                <div className="menu-label">{group.title}</div>
                {group.items.map((item) => {
                  n += 1;
                  const at = n;
                  return (
                    <div
                      key={item.id}
                      id={`palette-${at}`}
                      role="option"
                      aria-selected={at === active}
                      data-index={at}
                      data-highlighted={at === active ? '' : undefined}
                      className="menu-item min-h-9! cursor-default gap-3 px-2.5!"
                      onPointerMove={() => at !== active && setIndex(at)}
                      onClick={() => choose(item)}
                    >
                      <item.icon size={16} strokeWidth={1.8} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">
                        <Marked text={item.title} query={query} />
                      </span>
                      {item.meta && <span className="max-w-[40%] shrink-0 truncate text-label text-ink-3">{item.meta}</span>}
                      {item.shortcut && <Kbd keys={item.shortcut} />}
                    </div>
                  );
                })}
              </div>
            ))}
            {!flat.length && <p className="px-3 py-9 text-center text-small text-ink-2">{t('Nothing matches “{query}”.', { query: query.trim() })}</p>}
          </div>
          <p className="sr-only" role="status">
            {query ? t('{n} results', { n: flat.length }) : ''}
          </p>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function groupItems(items: Item[]): { title: string; items: Item[] }[] {
  const groups: { title: string; items: Item[] }[] = [];
  for (const item of items) {
    const group = groups.find((g) => g.title === item.group);
    if (group) group.items.push(item);
    else groups.push({ title: item.group, items: [item] });
  }
  return groups;
}
