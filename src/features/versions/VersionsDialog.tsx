import { useLiveQuery } from 'dexie-react-hooks';
import { History, RotateCcw, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BoardPicture } from '@/components/BoardPicture';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { reportError } from '@/features/boards/boardActions';
import { formatDateTime, formatRelative } from '@/lib/format';
import { t, tn } from '@/lib/i18n';
import { listSnapshots, saveSnapshot } from '@/storage/snapshots';
import { change, useEditor } from '@/stores/editor';
import { toast } from '@/stores/ui';
import type { BoardSnapshot } from '@/types/model';

const REASON = () => ({ auto: t('Automatic'), manual: t('Saved by you'), 'before-restore': t('Before a restore') });

export function VersionsDialog({ onClose }: { onClose: () => void }) {
  const board = useEditor((s) => s.board);
  const versions = useLiveQuery(() => (board ? listSnapshots(board.id) : []), [board?.id]);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    if (!selected && versions?.[0]) setSelected(versions[0].id);
  }, [selected, versions]);
  if (!board) return null;
  const active = versions?.find((v) => v.id === selected) ?? null;

  const keepNow = async () => {
    try {
      await saveSnapshot(board.id, Object.values(useEditor.getState().elements), 'manual');
      toast('success', t('Version saved.'));
    } catch (error) {
      reportError(error, t('The version could not be saved.'));
    }
  };

  const restore = async (version: BoardSnapshot) => {
    const { elements } = useEditor.getState();
    try {
      await saveSnapshot(board.id, Object.values(elements), 'before-restore');
    } catch (error) {
      return reportError(error, t('The current state could not be kept, so nothing was restored.'));
    }
    const kept = new Set(version.elements.map((el) => el.id));
    // An ordinary edit: it is saved like any other and can be undone.
    change(version.elements, { remove: Object.keys(elements).filter((id) => !kept.has(id)), select: [] });
    onClose();
    toast('success', t('Version from {date} restored.', { date: formatDateTime(version.createdAt) }));
  };

  return (
    <Dialog open onClose={onClose} title={t('Version history')} description={t('CronoBoard keeps the last 24 versions of this board on this device.')} width={760}>
      {versions?.length === 0 ? (
        <div className="px-6 pt-6 pb-10 text-center">
          <History size={26} strokeWidth={1.5} className="mx-auto mb-3 text-ink-3" aria-hidden />
          <p className="font-medium">{t('No versions yet')}</p>
          <p className="mx-auto mt-1 mb-4 max-w-sm text-small text-ink-2">{t('One is stored every five minutes while you work, and each time you leave the board.')}</p>
          <Button icon={Save} onClick={() => void keepNow()}>
            {t('Save a version now')}
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-5 px-5 pb-5 max-sm:flex-col-reverse">
          <div className="flex min-h-0 w-56 shrink-0 flex-col gap-2 max-sm:w-full">
            <ul className="min-h-0 flex-1 overflow-y-auto sm:max-h-[380px]" aria-label={t('Versions')}>
              {versions?.map((v) => (
                <li key={v.id}>
                  <button type="button" className="nav-row h-auto! py-2" aria-current={v.id === selected ? 'page' : undefined} onClick={() => setSelected(v.id)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-medium">{formatRelative(v.createdAt)}</span>
                      <span className="block truncate text-label font-normal opacity-75">
                        {REASON()[v.reason]} · {tn(v.elementCount, '{n} element', '{n} elements')}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Button icon={Save} onClick={() => void keepNow()}>
              {t('Save a version now')}
            </Button>
          </div>
          <div className="min-w-0 flex-1">
            {active && (
              <>
                <BoardPicture key={active.id} elements={active.elements} width={1200} className="w-full rounded-card border border-line" />
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-small text-ink-2">{formatDateTime(active.createdAt)}</span>
                  <Button variant="primary" icon={RotateCcw} onClick={() => void restore(active)}>
                    {t('Restore this version')}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
