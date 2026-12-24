import { Dialog as D } from 'radix-ui';
import { Check, Database, ExternalLink, Info, Palette, ShieldCheck, SlidersHorizontal, SquareDashed, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { navigate } from '@/app/router';
import { LogoMark, LogoWord } from '@/components/layout/Logo';
import { Button, IconButton } from '@/components/ui/Button';
import { NumberField, Select, Switch } from '@/components/ui/controls';
import { Segmented } from '@/components/ui/Segmented';
import { SwatchButton } from '@/components/ui/ColorPicker';
import { BOARD_COLORS } from '@/design-system/tokens';
import { reportError } from '@/features/boards/boardActions';
import { formatBytes, formatRelative } from '@/lib/format';
import { t, tn } from '@/lib/i18n';
import { backupWorkspace } from '@/features/transfer/backup';
import { deleteAssets, findUnusedAssets } from '@/storage/assets';
import { db } from '@/storage/db';
import { requestPersistence, storageUsage, type StorageUsage } from '@/storage/quota';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { closeDialog, confirm, toast, type SettingsSection } from '@/stores/ui';
import type { AccentName, BoardColor } from '@/types/model';

const REPOSITORY = 'https://github.com/gattomorto24/CronoBoard';

const Group = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="mb-6 last:mb-0">
    {title && <h3 className="mb-1.5 text-label font-semibold text-ink-2">{title}</h3>}
    <div className="divide-y divide-line rounded-card border border-line">{children}</div>
  </section>
);

const Row = ({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) => (
  <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5">
    <div className="min-w-0 flex-1 basis-44">
      <div className="text-small font-medium">{label}</div>
      {hint && <div className="mt-px text-label text-ink-2">{hint}</div>}
    </div>
    {children && <div className="flex shrink-0 items-center gap-2 max-sm:max-w-full">{children}</div>}
  </div>
);

function General() {
  const p = usePreferences();
  const colors: Record<BoardColor, string> = { blue: 'Blue', teal: 'Teal', green: 'Green', yellow: 'Yellow', orange: 'Orange', red: 'Red', pink: 'Pink', gray: 'Gray' };
  return (
    <>
      <Group>
        <Row label={t('Language')}>
          <Select
            label={t('Language')}
            className="w-44"
            value={p.language}
            options={[
              { value: 'system', label: t('System') },
              { value: 'en', label: 'English' },
              { value: 'it', label: 'Italiano' },
            ]}
            onChange={(language) => setPreferences({ language })}
          />
        </Row>
        <Row label={t('On startup')} hint={t('What you see when CronoBoard opens.')}>
          <Segmented
            label={t('On startup')}
            value={p.startup}
            options={[
              { value: 'home', label: t('Home') },
              { value: 'last-board', label: t('Last board') },
            ]}
            onChange={(startup) => setPreferences({ startup })}
          />
        </Row>
      </Group>
      <Group title={t('New boards')}>
        <Row label={t('Colour')} hint={t('Marks the board in lists.')}>
          {BOARD_COLORS.map((c) => (
            <SwatchButton key={c} size={20} swatch={{ name: colors[c], value: c }} selected={p.boardColor === c} onSelect={() => setPreferences({ boardColor: c })} />
          ))}
        </Row>
      </Group>
    </>
  );
}

const ACCENTS: { value: AccentName; name: string; color: string }[] = [
  { value: 'blue', name: 'Blue', color: '#3478f6' },
  { value: 'teal', name: 'Teal', color: '#12908a' },
  { value: 'green', name: 'Green', color: '#278c5b' },
  { value: 'orange', name: 'Orange', color: '#d9651a' },
  { value: 'red', name: 'Red', color: '#dc3e44' },
  { value: 'pink', name: 'Pink', color: '#d2437f' },
  { value: 'graphite', name: 'Graphite', color: '#4b4b55' },
];

function Appearance() {
  const p = usePreferences();
  return (
    <Group>
      <Row label={t('Theme')}>
        <Segmented
          label={t('Theme')}
          value={p.theme}
          options={[
            { value: 'light', label: t('Light') },
            { value: 'dark', label: t('Dark') },
            { value: 'system', label: t('System') },
          ]}
          onChange={(theme) => setPreferences({ theme })}
        />
      </Row>
      <Row label={t('Accent colour')}>
        {ACCENTS.map((a) => (
          <SwatchButton key={a.value} size={22} swatch={{ name: a.name, value: a.color }} selected={p.accent === a.value} onSelect={() => setPreferences({ accent: a.value })} />
        ))}
      </Row>
      <Row label={t('Interface density')} hint={t('Compact fits more in lists and panels.')}>
        <Segmented
          label={t('Interface density')}
          value={p.density}
          options={[
            { value: 'comfortable', label: t('Comfortable') },
            { value: 'compact', label: t('Compact') },
          ]}
          onChange={(density) => setPreferences({ density })}
        />
      </Row>
      <Row label={t('Reduce motion')} hint={t('Your system setting is always respected too.')}>
        <Switch label={t('Reduce motion')} checked={p.motion === 'reduced'} onChange={(on) => setPreferences({ motion: on ? 'reduced' : 'system' })} />
      </Row>
    </Group>
  );
}

function Canvas() {
  const p = usePreferences();
  const set = (patch: Partial<typeof p.canvas>) => setPreferences({ canvas: { ...p.canvas, ...patch } });
  return (
    <>
      <p className="mb-4 text-small text-ink-2">{t('Used for new boards. To change the board you are in, open its settings from the top bar.')}</p>
      <Group>
        <Row label={t('Background')}>
          <Segmented
            label={t('Background')}
            value={p.canvas.grid}
            options={[
              { value: 'dots', label: t('Dots') },
              { value: 'grid', label: t('Grid') },
              { value: 'lines', label: t('Lines') },
              { value: 'blank', label: t('Blank') },
            ]}
            onChange={(grid) => set({ grid })}
          />
        </Row>
        <Row label={t('Grid size')}>
          <div className="w-24">
            <NumberField label={t('Grid size')} suffix="px" value={p.canvas.gridSize} min={8} max={96} step={4} onChange={(gridSize) => set({ gridSize })} />
          </div>
        </Row>
        <Row label={t('Snap to grid')}>
          <Switch label={t('Snap to grid')} checked={p.canvas.snapToGrid} onChange={(snapToGrid) => set({ snapToGrid })} />
        </Row>
        <Row label={t('Smart guides')} hint={t('Align with nearby elements while moving and resizing.')}>
          <Switch label={t('Smart guides')} checked={p.canvas.smartGuides} onChange={(smartGuides) => set({ smartGuides })} />
        </Row>
        <Row label={t('Default zoom')} hint={t('For empty boards. The others open where you left them.')}>
          <div className="w-24">
            <NumberField label={t('Default zoom')} suffix="%" value={Math.round(p.defaultZoom * 100)} min={25} max={200} step={5} onChange={(z) => setPreferences({ defaultZoom: z / 100 })} />
          </div>
        </Row>
      </Group>
    </>
  );
}

function Storage() {
  const last = usePreferences((s) => s.lastBackupAt);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [counts, setCounts] = useState<{ boards: number; assets: number; unused: { ids: string[]; bytes: number } } | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([storageUsage(), db.boards.count(), db.assets.count(), findUnusedAssets()]).then(
      ([u, boards, assets, unused]) => {
        if (!alive) return;
        setUsage(u);
        setCounts({ boards, assets, unused });
      },
      (e: unknown) => console.warn('Storage details unavailable', e),
    );
    return () => {
      alive = false;
    };
  }, [revision]);

  const share = usage?.quota ? Math.min(1, usage.used / usage.quota) : 0;
  const clear = async () => {
    // Looked up again here: something may have been undone or restored since the panel opened.
    const { ids, bytes } = await findUnusedAssets();
    if (!ids.length) return setRevision((r) => r + 1);
    const ok = await confirm({
      title: t('Remove unused files?'),
      message: t('{size} of images and documents are no longer on any board, version or template.', { size: formatBytes(bytes) }),
      confirmLabel: t('Remove'),
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteAssets(ids);
      toast('success', t('{size} freed.', { size: formatBytes(bytes) }));
    } catch (error) {
      reportError(error, t('The files could not be removed.'));
    }
    setRevision((r) => r + 1);
  };

  return (
    <>
      <Group>
        <div className="px-4 py-3.5">
          <div className="flex items-baseline justify-between text-small">
            <span className="font-medium">{t('Space used')}</span>
            <span className="tnum text-ink-2">{usage ? t('{used} of about {quota}', { used: formatBytes(usage.used), quota: formatBytes(usage.quota) }) : '–'}</span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-3" role="meter" aria-label={t('Space used')} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${share > 0.8 ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${Math.max(1, share * 100)}%` }} />
          </div>
          <p className="tnum mt-2 text-label text-ink-2">{counts ? `${tn(counts.boards, '{n} board', '{n} boards')} · ${tn(counts.assets, '{n} file', '{n} files')}` : ' '}</p>
        </div>
        <Row
          label={t('Protected storage')}
          hint={usage?.persisted ? t('The browser will not clear your boards to make room.') : t('The browser may clear data when the disk is almost full.')}
        >
          {usage?.persisted ? (
            <span className="flex items-center gap-1.5 text-small font-medium text-success-ink">
              <Check size={15} strokeWidth={2.4} aria-hidden /> {t('On')}
            </span>
          ) : (
            <Button
              onClick={() =>
                void requestPersistence().then((granted) => {
                  setRevision((r) => r + 1);
                  toast(granted ? 'success' : 'info', granted ? t('Storage is protected.') : t('The browser did not allow it. Installing the site or adding a bookmark usually helps.'));
                })
              }
            >
              {t('Ask the browser')}
            </Button>
          )}
        </Row>
      </Group>
      <Group>
        <Row label={t('Backup')} hint={last ? t('Last backup: {when}', { when: formatRelative(last).toLowerCase() }) : t('No backup yet')}>
          <Button
            disabled={busy || !counts?.boards}
            onClick={() => {
              setBusy(true);
              void backupWorkspace().finally(() => setBusy(false));
            }}
          >
            {busy ? t('Preparing…') : t('Download backup')}
          </Button>
        </Row>
        <Row label={t('Restore')} hint={t('Bring boards back from a backup file.')}>
          <Button
            onClick={() => {
              closeDialog();
              navigate({ page: 'transfer' });
            }}
          >
            {t('Import & Export…')}
          </Button>
        </Row>
        <Row
          label={t('Unused files')}
          hint={counts?.unused.ids.length ? t('{size} no longer on any board.', { size: formatBytes(counts.unused.bytes) }) : t('Every stored file is in use.')}
        >
          <Button disabled={!counts?.unused.ids.length} onClick={() => void clear()}>
            {t('Remove…')}
          </Button>
        </Row>
      </Group>
    </>
  );
}

function Privacy() {
  const points = [
    [t('Your boards stay here'), t('Everything you create is saved in this browser, on this device. CronoBoard has no server that could receive it.')],
    [t('No accounts, no tracking'), t('No sign-up, cookies, analytics or advertising. Nobody can see how you use the app, not even who made it.')],
    [t('Files are never uploaded'), t('Images, PDFs and backups are read by the browser itself. A security policy built into the page blocks connections to other sites.')],
    [t('You hold the only copy'), t('Clearing this site’s data in the browser deletes your boards. Other browsers and devices cannot see them. Export a backup to move or protect them.')],
  ] as const;
  return (
    <ul className="flex flex-col gap-5">
      {points.map(([title, text]) => (
        <li key={title}>
          <h3 className="text-small font-semibold">{title}</h3>
          <p className="mt-0.5 max-w-prose text-small text-ink-2">{text}</p>
        </li>
      ))}
    </ul>
  );
}

function About() {
  const [open, setOpen] = useState<string | null>(null);
  const [licenses, setLicenses] = useState<{ name: string; version: string; license: string; text: string }[]>([]);
  useEffect(() => {
    void import('@/assets/licenses.json').then((m) => setLicenses(m.default));
  }, []);
  return (
    <>
      <div className="mb-6 flex items-center gap-4">
        <LogoMark size={48} />
        <div>
          <LogoWord className="text-section" />
          <p className="text-small text-ink-2">{t('Version {version}', { version: __APP_VERSION__ })} · Crono Industries</p>
        </div>
      </div>
      <Group>
        <Row label={t('Source code')} hint="github.com/gattomorto24/CronoBoard">
          <a className="btn btn-secondary" href={REPOSITORY} target="_blank" rel="noreferrer noopener">
            {t('Open on GitHub')}
            <ExternalLink size={14} aria-hidden />
          </a>
        </Row>
      </Group>
      <section>
        <h3 className="mb-1.5 text-label font-semibold text-ink-2">{t('Open source licences')}</h3>
        <ul className="divide-y divide-line rounded-card border border-line">
          {licenses.map((l) => (
            <li key={l.name}>
              <button type="button" className="flex min-h-9 w-full items-center gap-3 px-4 py-1.5 text-left text-small hover:bg-hover" aria-expanded={open === l.name} onClick={() => setOpen(open === l.name ? null : l.name)}>
                <span className="min-w-0 flex-1 truncate font-medium">{l.name}</span>
                <span className="tnum text-label text-ink-2">{l.version}</span>
                <span className="w-20 text-right text-label text-ink-2">{l.license}</span>
              </button>
              {open === l.name && <pre className="max-h-64 overflow-auto border-t border-line bg-surface-2 px-4 py-3 font-mono text-[11px] leading-4 whitespace-pre-wrap text-ink-2">{l.text}</pre>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const SECTIONS: { id: SettingsSection; label: string; icon: LucideIcon; content: () => ReactNode }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal, content: General },
  { id: 'appearance', label: 'Appearance', icon: Palette, content: Appearance },
  { id: 'canvas', label: 'Canvas', icon: SquareDashed, content: Canvas },
  { id: 'storage', label: 'Storage', icon: Database, content: Storage },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck, content: Privacy },
  { id: 'about', label: 'About', icon: Info, content: About },
];

export function SettingsDialog({ section, onClose }: { section?: SettingsSection | undefined; onClose: () => void }) {
  const [id, setId] = useState<SettingsSection>(section ?? 'general');
  const panel = useId();
  const current = SECTIONS.find((s) => s.id === id)!;
  return (
    <D.Root open onOpenChange={(open) => !open && onClose()}>
      <D.Portal>
        <D.Overlay className="scrim anim-fade" />
        <D.Content className="dialog anim-dialog" data-sheet style={{ '--dialog-w': '780px' } as React.CSSProperties} aria-describedby={undefined}>
          <div className="flex h-[min(580px,86vh)] min-h-0 max-sm:flex-col">
            <div className="flex w-52 shrink-0 flex-col border-r border-line bg-surface-2/60 p-2.5 max-sm:w-full max-sm:border-r-0 max-sm:border-b max-sm:pb-2">
              <D.Title className="tight px-2 pt-2 pb-3 text-[16px] leading-6 font-semibold max-sm:pb-1.5">{t('Settings')}</D.Title>
              <div role="tablist" aria-orientation="vertical" aria-label={t('Settings')} className="flex flex-col gap-px max-sm:flex-row max-sm:overflow-x-auto">
                {SECTIONS.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    id={`${panel}-${s.id}`}
                    aria-selected={s.id === id}
                    aria-controls={panel}
                    aria-current={s.id === id ? 'page' : undefined}
                    tabIndex={s.id === id ? 0 : -1}
                    className="nav-row max-sm:w-auto!"
                    onClick={() => setId(s.id)}
                    onKeyDown={(e) => {
                      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
                      if (!step) return;
                      e.preventDefault();
                      const next = SECTIONS[(i + step + SECTIONS.length) % SECTIONS.length]!;
                      setId(next.id);
                      document.getElementById(`${panel}-${next.id}`)?.focus();
                    }}
                  >
                    <s.icon size={16} strokeWidth={1.8} className="max-sm:hidden" aria-hidden />
                    {t(s.label)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <header className="flex items-center justify-between py-3 pr-3 pl-6 max-sm:absolute max-sm:top-1 max-sm:right-1 max-sm:p-1.5">
                <h2 className="tight text-[15px] font-semibold max-sm:sr-only">{t(current.label)}</h2>
                <IconButton icon={X} label={t('Close')} tooltip={false} size={28} iconSize={16} onClick={onClose} />
              </header>
              <div key={id} id={panel} role="tabpanel" aria-labelledby={`${panel}-${id}`} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-6 pt-1 pb-6 outline-none max-sm:px-4 max-sm:pt-4">
                <current.content />
              </div>
            </div>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
