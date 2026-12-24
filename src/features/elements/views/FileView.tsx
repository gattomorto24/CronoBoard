import {
  ChevronLeft,
  ChevronRight,
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Maximize2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import { formatBytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { renderPdfPage } from '@/services/pdf';
import { update } from '@/stores/editor';
import { openDialog } from '@/stores/ui';
import { useViewport } from '@/stores/viewport';
import type { FileElement } from '@/types/model';
import { isPdf } from '../defaults';
import { downloadAsset } from '../fileActions';
import { PDF_HEADER } from '../metrics';



export function fileIcon(mime: string, name: string): LucideIcon {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (mime.startsWith('audio/')) return FileAudio;
  if (mime.startsWith('video/')) return FileVideo;
  if (['zip', 'rar', '7z', 'gz', 'tar'].includes(ext)) return FileArchive;
  if (['xls', 'xlsx', 'csv', 'ods', 'numbers'].includes(ext)) return FileSpreadsheet;
  if (mime.startsWith('text/') || ['pdf', 'doc', 'docx', 'odt', 'rtf', 'pages', 'md'].includes(ext)) return FileText;
  return FileIcon;
}

/** Paints one PDF page into a canvas that fills its parent. Re-renders sharper as you zoom in. */
export function PdfPage({ assetId, page, width }: { assetId: string; page: number; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    let alive = true;
    renderPdfPage(assetId, page, width).then(
      (source) => {
        const target = ref.current;
        if (!alive || !target) return;
        target.width = source.width;
        target.height = source.height;
        target.getContext('2d')!.drawImage(source, 0, 0);
        setState('ready');
      },
      () => alive && setState('error'),
    );
    return () => {
      alive = false;
    };
  }, [assetId, page, width]);
  return (
    <>
      <canvas ref={ref} className="block size-full object-contain transition-opacity duration-150" style={{ opacity: state === 'ready' ? 1 : 0 }} />
      {state !== 'ready' && (
        <span className="absolute inset-0 grid place-items-center text-label text-ink-2" role="status">
          {state === 'error' ? t('This PDF could not be displayed.') : t('Loading page…')}
        </span>
      )}
    </>
  );
}

function PdfView({ el }: { el: FileElement }) {
  // Coarse zoom steps keep re-rendering rare while still ending up crisp.
  const scale = useViewport((s) => (s.moving ? null : Math.min(4, 2 ** Math.ceil(Math.log2(Math.max(0.25, s.zoom))))));
  const settled = useRef(1);
  if (scale !== null) settled.current = scale;
  const width = el.w * settled.current * Math.min(2, window.devicePixelRatio);
  const go = (page: number) => update(el.id, { page }, { mergeKey: `page:${el.id}` });
  return (
    <div className="card-el flex size-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--c-line)] pr-1.5 pl-3" style={{ height: PDF_HEADER }}>
        <FileText size={16} strokeWidth={1.8} className="text-danger" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-small font-medium" title={el.name}>
          {el.name}
        </span>
        <span className="tnum text-caption text-ink-2">{formatBytes(el.size)}</span>
        <span className="flex" data-interactive>
          <IconButton icon={Maximize2} size={28} iconSize={14} label={t('Open full view')} onClick={() => openDialog({ kind: 'pdf', elementId: el.id })} />
          <IconButton icon={Download} size={28} iconSize={14} label={t('Download original')} onClick={() => void downloadAsset(el.assetId, el.name)} />
        </span>
      </div>
      <div className="relative min-h-0 flex-1 bg-[#fff]">
        <PdfPage assetId={el.assetId} page={el.page} width={width} />
        {el.pageCount > 1 && (
          <div className="material absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full p-0.5" data-interactive>
            <IconButton icon={ChevronLeft} size={26} iconSize={15} tooltip={false} label={t('Previous page')} disabled={el.page <= 1} onClick={() => go(el.page - 1)} />
            <span className="tnum min-w-12 text-center text-label font-medium text-ink">
              {el.page} / {el.pageCount}
            </span>
            <IconButton icon={ChevronRight} size={26} iconSize={15} tooltip={false} label={t('Next page')} disabled={el.page >= el.pageCount} onClick={() => go(el.page + 1)} />
          </div>
        )}
      </div>
    </div>
  );
}

export function FileView({ el }: { el: FileElement }) {
  if (isPdf(el)) return <PdfView el={el} />;
  const Icon = fileIcon(el.mime, el.name);
  return (
    <div className="card-el flex h-full items-center gap-3 px-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-surface-2 text-ink-2">
        <Icon size={20} strokeWidth={1.6} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-small font-medium" title={el.name}>
          {el.name}
        </span>
        <span className="block text-label text-ink-2">{formatBytes(el.size)}</span>
      </span>
      <span data-interactive>
        <IconButton icon={Download} size={30} iconSize={16} label={t('Download original')} onClick={() => void downloadAsset(el.assetId, el.name)} />
      </span>
    </div>
  );
}
