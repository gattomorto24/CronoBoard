import { useLiveQuery } from 'dexie-react-hooks';
import { LayoutTemplate, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BoardPicture } from '@/components/BoardPicture';
import { Button } from '@/components/ui/Button';
import { ContextMenuArea } from '@/components/ui/Menu';
import { Dialog } from '@/components/ui/Dialog';
import { PageHeader } from '@/features/dashboard/Dashboard';
import { fuzzyFilter } from '@/lib/fuzzy';
import { t, tn } from '@/lib/i18n';
import { db } from '@/storage/db';
import { confirm, toast } from '@/stores/ui';
import type { Template, TemplateCategory } from '@/types/model';
import { startFromTemplate } from './actions';
import { CATEGORIES } from './categories';
import { builtInTemplates } from './library';

type Filter = 'all' | 'mine' | TemplateCategory;

async function removeTemplate(template: Template): Promise<boolean> {
  const ok = await confirm({
    title: t('Delete the template “{name}”?', { name: template.name }),
    message: t('Boards already made from it are not affected.'),
    confirmLabel: t('Delete'),
    danger: true,
  });
  if (!ok) return false;
  await db.templates.delete(template.id);
  toast('success', t('Template deleted.'));
  return true;
}

function Preview({ template, onClose }: { template: Template; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onClose={onClose} title={template.name} description={template.description || t(template.category)} width={820}>
      <div className="min-h-0 overflow-y-auto px-5">
        <BoardPicture elements={template.elements} width={1556} className="w-full rounded-card border border-line" />
      </div>
      <footer className="flex flex-wrap items-center gap-2 px-5 pt-4 pb-5">
        <span className="mr-auto text-small text-ink-2">
          {t(template.category)}
          {template.elements.length > 0 && ` · ${tn(template.elements.length, '{n} element', '{n} elements')}`}
        </span>
        {!template.builtIn && (
          <Button variant="danger-quiet" icon={Trash2} onClick={() => void removeTemplate(template).then((gone) => gone && onClose())}>
            {t('Delete')}
          </Button>
        )}
        <Button
          variant="primary"
          autoFocus
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void startFromTemplate(template).then(() => setBusy(false));
          }}
        >
          {t('Use this template')}
        </Button>
      </footer>
    </Dialog>
  );
}

export default function TemplatesPage() {
  const mine = useLiveQuery(() => db.templates.orderBy('id').toArray(), []);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Template | null>(null);
  const templates = useMemo(() => [...(mine ?? []).sort((a, b) => b.createdAt - a.createdAt), ...builtInTemplates()], [mine]);
  const visible = useMemo(() => {
    const list = templates.filter((x) => filter === 'all' || (filter === 'mine' ? !x.builtIn : x.category === filter));
    return query.trim() ? fuzzyFilter(list, query, (x) => `${x.name} ${x.description} ${t(x.category)}`).map(({ positions: _, ...x }) => templates.find((y) => y.id === x.id)!) : list;
  }, [templates, filter, query]);
  const filters: Filter[] = ['all', ...(mine?.length ? (['mine'] as const) : []), ...CATEGORIES];

  return (
    <>
      <PageHeader title={t('Templates')}>
        <label className="relative w-64 max-sm:w-full">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" aria-hidden />
          <input type="search" className="field pl-8!" placeholder={t('Search templates')} aria-label={t('Search templates')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </PageHeader>
      <div className="mt-5 mb-6 flex gap-1 overflow-x-auto max-md:-mx-5 max-md:px-5" role="toolbar" aria-label={t('Categories')}>
        {filters.map((f) => (
          <button key={f} type="button" className="nav-row w-auto! shrink-0 px-3!" aria-pressed={filter === f} aria-current={filter === f ? 'page' : undefined} onClick={() => setFilter(f)}>
            {f === 'all' ? t('All') : f === 'mine' ? t('My templates') : t(f)}
          </button>
        ))}
      </div>
      {visible.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-x-5 gap-y-7">
          {visible.map((template) => {
            const card = (
              <li key={template.id} className="group relative">
                <button type="button" className="block w-full rounded-card text-left outline-offset-3" onClick={() => setOpen(template)}>
                  <span className="relative block overflow-hidden rounded-card border border-line transition-[border-color,box-shadow] duration-150 group-hover:border-line-strong group-hover:shadow-[var(--shadow-2)]">
                    {template.elements.length ? (
                      <BoardPicture elements={template.elements} className="w-full" />
                    ) : (
                      <span className="grid aspect-[16/10] place-items-center bg-canvas" style={{ backgroundImage: 'radial-gradient(circle, var(--c-grid) 1px, transparent 1.4px)', backgroundSize: '16px 16px' }}>
                        <Plus size={22} strokeWidth={1.6} className="text-ink-2" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="font-[550] tight mt-2.5 block px-1 text-body">{template.name}</span>
                  <span className="line-clamp-2 px-1 text-small text-ink-2">{template.description}</span>
                </button>
              </li>
            );
            return template.builtIn ? (
              card
            ) : (
              <ContextMenuArea key={template.id} items={[{ label: t('Delete template'), icon: Trash2, danger: true, onSelect: () => void removeTemplate(template) }]}>
                {card}
              </ContextMenuArea>
            );
          })}
        </ul>
      ) : (
        <div className="mx-auto mt-[12vh] max-w-xs text-center">
          <LayoutTemplate size={26} strokeWidth={1.5} className="mx-auto mb-3.5 text-ink-3" aria-hidden />
          <h2 className="tight text-body font-semibold">{t('Nothing found')}</h2>
          <p className="mt-1 text-small text-ink-2">{t('Try another word or category.')}</p>
        </div>
      )}
      {open && <Preview template={open} onClose={() => setOpen(null)} />}
    </>
  );
}
