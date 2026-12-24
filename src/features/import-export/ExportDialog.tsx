import { Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { Switch } from '@/components/ui/controls';
import { Dialog, DialogFooter } from '@/components/ui/Dialog';
import { fileName } from '@/lib/format';
import { downloadBlob } from '@/lib/download';
import { t } from '@/lib/i18n';
import { autosaver, lookup, useEditor, withGroups } from '@/stores/editor';
import { usePreferences } from '@/stores/preferences';
import { toast } from '@/stores/ui';
import { visibleRect } from '@/stores/viewport';
import { exportPicture, pictureArea, safeScale, type PictureFormat } from './exportBoard';

type Format = PictureFormat | 'cronoboard';
type Scope = 'board' | 'selection' | 'viewport';

const FORMATS: { value: Format; label: string; note: string }[] = [
  { value: 'png', label: 'PNG', note: 'Best for sharing. Supports a transparent background.' },
  { value: 'jpeg', label: 'JPEG', note: 'Smaller files, good for photos.' },
  { value: 'svg', label: 'SVG', note: 'Vector: stays sharp at any size.' },
  { value: 'pdf', label: 'PDF', note: 'One page, ready to print.' },
  { value: 'cronoboard', label: 'CronoBoard', note: 'Fully editable copy of the board, images and files included. Import it on any device.' },
];

export function ExportDialog({ scope: initial = 'board', onClose }: { scope?: Scope | undefined; onClose: () => void }) {
  const board = useEditor((s) => s.board)!;
  const elements = useEditor((s) => s.elements);
  const selection = useEditor((s) => s.selection);
  const theme = usePreferences((s) => s.resolvedTheme);
  const [format, setFormat] = useState<Format>('png');
  const [scope, setScope] = useState<Scope>(initial === 'selection' && !selection.length ? 'board' : initial);
  const [scale, setScale] = useState<'1' | '2' | '3' | '4'>('2');
  const [appearance, setAppearance] = useState<'light' | 'dark'>(theme);
  const [background, setBackground] = useState(true);
  const [grid, setGrid] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'working'>('idle');
  const [viewport] = useState(() => visibleRect());

  const items = useMemo(() => {
    if (scope === 'selection') {
      const ids = new Set(withGroups(selection));
      return Object.values(elements).filter((el) => ids.has(el.id));
    }
    return Object.values(elements);
  }, [elements, scope, selection]);
  const picture = format !== 'cronoboard';
  const area = useMemo(() => pictureArea(items, lookup, scope === 'viewport' ? viewport : null), [items, scope, viewport]);
  const opaque = format === 'jpeg' || format === 'pdf';
  const wanted = Number(scale);
  const real = area ? safeScale(area, wanted) : wanted;
  const vector = format === 'svg';

  useEffect(() => {
    if (!picture || !area) return setPreview(null);
    let alive = true;
    let url: string | null = null;
    const timer = setTimeout(() => {
      exportPicture(items, lookup, {
        format: 'png',
        theme: appearance,
        scale: Math.min(2, 880 / area.w, 480 / area.h),
        background: background || opaque,
        grid: grid ? board.canvas : null,
        title: board.name,
        area,
      }).then(
        (blob) => {
          if (!alive) return;
          url = URL.createObjectURL(blob);
          setPreview(url);
        },
        (e: unknown) => console.warn('Preview failed', e),
      );
    }, 60);
    return () => {
      alive = false;
      clearTimeout(timer);
      // The next preview replaces the picture first, then this one can go.
      if (url) setTimeout(() => URL.revokeObjectURL(url!), 1000);
    };
  }, [picture, area, items, appearance, background, opaque, grid, board.canvas, board.name]);

  const run = async () => {
    setState('working');
    try {
      if (format === 'cronoboard') {
        await autosaver()?.flush();
        const { exportBoardFile } = await import('./archive');
        downloadBlob(await exportBoardFile(board.id), fileName(board.name, 'cronoboard'));
      } else {
        const blob = await exportPicture(items, lookup, {
          format,
          theme: appearance,
          scale: vector ? 1 : wanted,
          background: background || opaque,
          grid: grid ? board.canvas : null,
          title: board.name,
          area,
        });
        downloadBlob(blob, fileName(board.name, format === 'jpeg' ? 'jpg' : format));
      }
      toast('success', t('“{name}” exported.', { name: board.name }));
      onClose();
    } catch (error) {
      console.error(error);
      toast('error', t('The export failed. Try a lower resolution or a smaller area.'));
      setState('idle');
    }
  };

  return (
    <Dialog open onClose={onClose} title={t('Export')} width={560}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-1">
        <Segmented label={t('Format')} value={format} options={FORMATS} onChange={setFormat} className="max-sm:flex-wrap" />
        <p className="-mt-1.5 text-label text-ink-2">{t(FORMATS.find((f) => f.value === format)!.note)}</p>

        {picture && (
          <>
            <div
              className="grid h-52 place-items-center overflow-hidden rounded-card border border-line"
              style={{ background: background || opaque ? 'var(--surface-2)' : 'repeating-conic-gradient(var(--surface-2) 0 25%, var(--surface) 0 50%) 0 0 / 16px 16px' }}
            >
              {area ? (
                preview && <img src={preview} alt={t('Preview of the exported picture')} className="max-h-48 max-w-[calc(100%-16px)] rounded-xs object-contain" />
              ) : (
                <p className="text-small text-ink-2">{t('There is nothing to export yet.')}</p>
              )}
            </div>
            <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 text-small max-sm:grid-cols-1 max-sm:gap-y-1.5">
              <span className="text-ink-2">{t('Area')}</span>
              <Segmented
                label={t('Area')}
                value={scope}
                options={[
                  { value: 'board', label: t('Entire board') },
                  ...(selection.length ? [{ value: 'selection' as const, label: t('Selection') }] : []),
                  { value: 'viewport', label: t('Current view') },
                ]}
                onChange={setScope}
              />
              {!vector && (
                <>
                  <span className="text-ink-2">{t('Resolution')}</span>
                  <Segmented
                    label={t('Resolution')}
                    value={scale}
                    options={[
                      { value: '1', label: '1×' },
                      { value: '2', label: '2×' },
                      { value: '3', label: '3×' },
                      { value: '4', label: '4×' },
                    ]}
                    onChange={setScale}
                  />
                </>
              )}
              <span className="text-ink-2">{t('Appearance')}</span>
              <Segmented
                label={t('Appearance')}
                value={appearance}
                options={[
                  { value: 'light', label: t('Light') },
                  { value: 'dark', label: t('Dark') },
                ]}
                onChange={setAppearance}
              />
              {!opaque && (
                <>
                  <span className="text-ink-2">{t('Background')}</span>
                  <span className="flex justify-end">
                    <Switch label={t('Background')} checked={background} onChange={setBackground} />
                  </span>
                </>
              )}
              {board.canvas.grid !== 'blank' && (
                <>
                  <span className="text-ink-2">{t('Include grid')}</span>
                  <span className="flex justify-end">
                    <Switch label={t('Include grid')} checked={grid} onChange={setGrid} />
                  </span>
                </>
              )}
            </div>
            {area && !vector && (
              <p className="tnum text-label text-ink-2" role="status">
                {t('{w} × {h} px', { w: Math.round(area.w * real).toLocaleString(), h: Math.round(area.h * real).toLocaleString() })}
                {real < wanted && ` · ${t('Reduced to the largest size this browser can create.')}`}
              </p>
            )}
          </>
        )}
      </div>
      <DialogFooter>
        <Button onClick={onClose}>{t('Cancel')}</Button>
        <Button variant="primary" icon={Download} disabled={state === 'working' || (picture && !area)} onClick={() => void run()}>
          {state === 'working' ? t('Exporting…') : t('Export')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
