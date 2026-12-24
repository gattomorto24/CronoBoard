import { Archive, Download, FileInput, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { navigate } from '@/app/router';
import { Button, IconButton } from '@/components/ui/Button';
import { reportError } from '@/features/boards/boardActions';
import { refreshThumbnail } from '@/features/boards/thumbnails';
import { downloadBoardFile } from '@/features/dashboard/boardMenu';
import { PageHeader } from '@/features/dashboard/Dashboard';
import { Thumbnail } from '@/features/dashboard/Thumbnail';
import { sortBoards } from '@/features/dashboard/useBoards';
import { importArchive, readArchive, restoreWorkspace, type ArchiveContent } from '@/features/import-export/archive';
import { fuzzyMatch } from '@/lib/fuzzy';
import { pickFiles } from '@/lib/download';
import { formatDateTime, formatRelative } from '@/lib/format';
import { t, tn } from '@/lib/i18n';
import { ImportError } from '@/storage/errors';
import { usePreferences } from '@/stores/preferences';
import { confirm, toast } from '@/stores/ui';
import type { Board } from '@/types/model';
import { backupWorkspace } from './backup';

const Card = ({ title, text, children }: { title: string; text: string; children: React.ReactNode }) => (
  <section className="rounded-card border border-line bg-surface p-5">
    <h2 className="tight text-body font-semibold">{title}</h2>
    <p className="mt-1 max-w-prose text-small text-ink-2">{text}</p>
    <div className="mt-4">{children}</div>
  </section>
);

function ImportCard() {
  const [over, setOver] = useState(false);
  const [state, setState] = useState<{ step: 'idle' } | { step: 'busy' } | { step: 'review'; name: string; content: ArchiveContent }>({ step: 'idle' });

  const fail = (error: unknown) => {
    console.error(error);
    setState({ step: 'idle' });
    if (error instanceof ImportError) toast('error', t(error.message));
    else reportError(error, t('The file could not be imported.'));
  };

  const finish = (boards: Board[]) => {
    boards.forEach((b) => void refreshThumbnail(b.id));
    setState({ step: 'idle' });
    const [first] = boards;
    if (boards.length === 1) toast('success', t('“{name}” imported.', { name: first!.name }), { action: { label: t('Open'), run: () => navigate({ page: 'board', id: first!.id }) } });
    else toast('success', tn(boards.length, '{n} board imported.', '{n} boards imported.'), { action: { label: t('Show'), run: () => navigate({ page: 'all' }) } });
  };

  const open = async (files: File[]) => {
    if (!files.length) return;
    setState({ step: 'busy' });
    try {
      const imported: Board[] = [];
      for (const file of files) {
        const content = await readArchive(file);
        // Single boards go straight in. A backup asks what to do with it first.
        if (content.kind === 'workspace') return setState({ step: 'review', name: file.name, content });
        imported.push(...(await importArchive(content)));
      }
      finish(imported);
    } catch (error) {
      fail(error);
    }
  };

  const apply = async (mode: 'add' | 'replace', content: ArchiveContent) => {
    if (mode === 'replace') {
      const ok = await confirm({
        title: t('Replace everything in this workspace?'),
        message: t('All current boards, versions, folders and templates will be erased and replaced by the backup. This cannot be undone.'),
        confirmLabel: t('Replace everything'),
        danger: true,
      });
      if (!ok) return;
    }
    setState({ step: 'busy' });
    try {
      finish(await (mode === 'add' ? importArchive(content) : restoreWorkspace(content)));
    } catch (error) {
      fail(error);
    }
  };

  return (
    <Card title={t('Import')} text={t('Open a .cronoboard file: a single board or a full backup. Files are checked before anything is added.')}>
      {state.step === 'review' ? (
        <div className="rounded-control bg-surface-2 p-4">
          <p className="truncate text-small font-semibold">{state.name}</p>
          <p className="mt-0.5 text-small text-ink-2">
            {t('Backup from {date}', { date: formatDateTime(state.content.createdAt) })} · {tn(state.content.boards.length, '{n} board', '{n} boards')} · {tn(state.content.assets.length, '{n} file', '{n} files')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void apply('add', state.content)}>
              {t('Add to my boards')}
            </Button>
            <Button variant="danger-quiet" onClick={() => void apply('replace', state.content)}>
              {t('Replace everything…')}
            </Button>
            <Button variant="ghost" onClick={() => setState({ step: 'idle' })}>
              {t('Cancel')}
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={state.step === 'busy'}
          className={`flex w-full flex-col items-center gap-1 rounded-card border-[1.5px] border-dashed px-6 py-9 text-center transition-colors duration-120 ${over ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-accent hover:bg-hover'}`}
          onClick={() => void pickFiles('.cronoboard', true).then(open)}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('Files')) return;
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void open([...e.dataTransfer.files]);
          }}
        >
          <FileInput size={22} strokeWidth={1.6} className="mb-1.5 text-ink-2" aria-hidden />
          <span className="text-small font-medium">{state.step === 'busy' ? t('Reading the file…') : t('Drop a file here, or click to choose one')}</span>
          <span className="text-label text-ink-2">{t('Nothing is uploaded: the file is read by this browser.')}</span>
        </button>
      )}
    </Card>
  );
}

export default function TransferPage({ boards }: { boards: Board[] }) {
  const last = usePreferences((s) => s.lastBackupAt);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const live = useMemo(() => sortBoards(boards.filter((b) => !b.trashedAt && fuzzyMatch(query, b.name)), 'updated'), [boards, query]);
  return (
    <>
      <PageHeader title={t('Import & Export')} />
      <div className="mt-6 grid max-w-3xl gap-4">
        <Card title={t('Back up everything')} text={t('One file with every board, image, document, folder and template. Keep it on another disk or in a folder you sync.')}>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              icon={Archive}
              disabled={busy || !boards.length}
              onClick={() => {
                setBusy(true);
                void backupWorkspace().finally(() => setBusy(false));
              }}
            >
              {busy ? t('Preparing…') : t('Download backup')}
            </Button>
            <span className="text-small text-ink-2">{last ? t('Last backup: {when}', { when: formatRelative(last).toLowerCase() }) : t('No backup yet')}</span>
          </div>
        </Card>
        <ImportCard />
        <Card title={t('Export a single board')} text={t('Saves an editable .cronoboard file. For PNG, JPEG, SVG or PDF, open the board and choose Export.')}>
          {boards.length > 6 && (
            <label className="relative mb-2 block">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" aria-hidden />
              <input type="search" className="field pl-8!" placeholder={t('Search boards')} aria-label={t('Search boards')} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}
          <ul className="-mx-2 max-h-96 overflow-y-auto">
            {live.map((board) => (
              <li key={board.id} className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-hover">
                <Thumbnail board={board} className="h-9 w-[58px] shrink-0 rounded-sm border border-line" />
                <span className="min-w-0 flex-1 truncate text-small font-medium">{board.name}</span>
                <span className="text-label text-ink-2 max-sm:hidden">{formatRelative(board.updatedAt)}</span>
                <IconButton icon={Download} label={t('Export “{name}”', { name: board.name })} tooltip={false} size={30} iconSize={16} onClick={() => void downloadBoardFile(board)} />
              </li>
            ))}
          </ul>
          {!live.length && <p className="text-small text-ink-2">{t('No boards to show.')}</p>}
        </Card>
      </div>
    </>
  );
}
