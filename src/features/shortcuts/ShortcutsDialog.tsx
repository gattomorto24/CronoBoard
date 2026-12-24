import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Kbd } from '@/components/ui/Kbd';
import { COMMANDS } from '@/features/commands/registry';
import { fuzzyMatch } from '@/lib/fuzzy';
import { t } from '@/lib/i18n';

type Entry = { title: string; keys: string[] };

/** Generated from the command registry, so this list can never disagree with what the keys do. */
function sections(): { title: string; entries: Entry[] }[] {
  const of = (...groups: string[]): Entry[] =>
    COMMANDS.filter((c) => c.shortcut && groups.includes(c.group) && c.id !== 'arrange.unlock').map((c) => ({ title: c.id === 'arrange.lock' ? t('Lock or unlock') : t(c.title), keys: [c.shortcut!] }));
  return [
    { title: t('Tools and elements'), entries: of('Tools', 'Insert') },
    {
      title: t('Canvas'),
      entries: [
        { title: t('Move the canvas'), keys: ['Space'] },
        ...of('View'),
        { title: t('Next or previous element'), keys: ['Tab', 'Shift+Tab'] },
        { title: t('Nudge selection'), keys: ['Left', 'Up', 'Down', 'Right'] },
        { title: t('Keep proportions, or straight lines'), keys: ['Shift'] },
        { title: t('Ignore guides, or resize from the centre'), keys: ['Alt'] },
      ],
    },
    { title: t('Edit'), entries: [...of('Edit'), { title: t('Write in the selected element'), keys: ['Enter'] }, { title: t('Stop writing, or clear the selection'), keys: ['Escape'] }] },
    { title: t('Arrange'), entries: of('Arrange') },
    {
      title: t('Application'),
      entries: [{ title: t('Command palette'), keys: ['Mod+K'] }, ...of('Board'), { title: t('Settings'), keys: ['Mod+,'] }, { title: t('Keyboard shortcuts'), keys: ['?'] }],
    },
    {
      title: t('Text'),
      entries: [
        { title: t('Bold'), keys: ['Mod+B'] },
        { title: t('Italic'), keys: ['Mod+I'] },
        { title: t('Underline'), keys: ['Mod+U'] },
        { title: t('Indent list item'), keys: ['Tab'] },
      ],
    },
  ];
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const all = useMemo(sections, []);
  const visible = all
    .map((s) => ({ ...s, entries: s.entries.filter((e) => fuzzyMatch(query, e.title) || e.keys.some((k) => k.toLowerCase() === query.trim().toLowerCase())) }))
    .filter((s) => s.entries.length);
  return (
    <Dialog open onClose={onClose} title={t('Keyboard shortcuts')} width={780}>
      <div className="px-5 pb-3">
        <label className="relative block">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" aria-hidden />
          <input autoFocus type="search" className="field pl-8!" placeholder={t('Search shortcuts')} aria-label={t('Search shortcuts')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <div tabIndex={0} role="region" aria-label={t('Keyboard shortcuts')} className="min-h-0 flex-1 columns-2 gap-10 overflow-y-auto px-5 pb-6 max-sm:columns-1">
        {visible.map((s) => (
          <section key={s.title} className="mb-5 break-inside-avoid">
            <h3 className="mb-1 text-label font-semibold text-ink-2">{s.title}</h3>
            <dl>
              {s.entries.map((e) => (
                <div key={`${e.title}${e.keys.join()}`} className="flex min-h-8 items-center justify-between gap-4 border-b border-line py-1 last:border-b-0">
                  <dt className="text-small">{e.title}</dt>
                  <dd className="flex shrink-0 gap-1.5">
                    {e.keys.map((k) => (
                      <Kbd key={k} keys={k} boxed />
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {!visible.length && <p className="py-8 text-center text-small text-ink-2">{t('No shortcut matches “{query}”.', { query })}</p>}
      </div>
    </Dialog>
  );
}
