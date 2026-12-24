import { Download, Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { downloadAsset } from '@/features/elements/fileActions';
import { PdfPage } from '@/features/elements/views/FileView';
import { formatBytes } from '@/lib/format';
import { t, tn } from '@/lib/i18n';
import { clamp } from '@/lib/math';
import { getPdf } from '@/services/pdf';
import { useEditor } from '@/stores/editor';
import type { FileElement, Id } from '@/types/model';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

/** Pages mount when they come close to the viewport, so long documents open instantly. */
function LazyPage({ assetId, page, width, ratio, onVisible }: { assetId: Id; page: number; width: number; ratio: number; onVisible: (page: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const report = useRef(onVisible);
  report.current = onVisible;
  useEffect(() => {
    const node = ref.current!;
    const root = node.closest('[data-pages]');
    const loader = new IntersectionObserver(([e]) => setNear(e!.isIntersecting), { root, rootMargin: '900px 0px' });
    const reader = new IntersectionObserver(([e]) => e!.isIntersecting && report.current(page), { root, rootMargin: '-45% 0px -45% 0px' });
    loader.observe(node);
    reader.observe(node);
    return () => {
      loader.disconnect();
      reader.disconnect();
    };
  }, [page]);
  return (
    <div ref={ref} data-page={page} className="relative mx-auto shrink-0 bg-[#fff] shadow-[var(--shadow-2)]" style={{ width, height: width * ratio }}>
      {near && <PdfPage assetId={assetId} page={page} width={width * Math.min(2, window.devicePixelRatio)} />}
      <span className="sr-only">{t('Page {n}', { n: page })}</span>
    </div>
  );
}

export function PdfDialog({ elementId, onClose }: { elementId: Id; onClose: () => void }) {
  const [el] = useState(() => useEditor.getState().elements[elementId] as FileElement | undefined);
  const [ratios, setRatios] = useState<number[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(el?.page ?? 1);
  const [room, setRoom] = useState(800);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!el) return;
    let alive = true;
    getPdf(el.assetId)
      .then((doc) =>
        Promise.all(
          Array.from({ length: doc.numPages }, async (_, i) => {
            const { width, height } = (await doc.getPage(i + 1)).getViewport({ scale: 1 });
            return height / width;
          }),
        ),
      )
      .then(
        (r) => alive && setRatios(r),
        () => alive && setFailed(true),
      );
    return () => {
      alive = false;
    };
  }, [el]);

  const goTo = (n: number, smooth = true) =>
    scroller.current?.querySelector(`[data-page="${n}"]`)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' });

  useEffect(() => {
    if (ratios && el && el.page > 1) goTo(el.page, false);
  }, [ratios, el]);

  if (!el) return null;
  const width = Math.min(room - 32, 860) * zoom;
  const step = (d: number) => setZoom(ZOOMS[clamp(ZOOMS.indexOf(zoom) + d, 0, ZOOMS.length - 1)]!);

  return (
    <Dialog open onClose={onClose} title={el.name} width={1040} bare className="h-[calc(100dvh-48px)]!">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line pr-2 pl-4">
        <span className="min-w-0 flex-1 truncate text-small font-medium">{el.name}</span>
        <span className="tnum text-label text-ink-2 max-sm:hidden">
          {formatBytes(el.size)} · {tn(el.pageCount, '{n} page', '{n} pages')}
        </span>
        <IconButton icon={Minus} label={t('Zoom out')} size={30} iconSize={15} disabled={zoom === ZOOMS[0]} onClick={() => step(-1)} />
        <span className="tnum w-10 text-center text-label">{Math.round(zoom * 100)}%</span>
        <IconButton icon={Plus} label={t('Zoom in')} size={30} iconSize={15} disabled={zoom === ZOOMS.at(-1)} onClick={() => step(1)} />
        <IconButton icon={Download} label={t('Download original')} size={30} iconSize={15} onClick={() => void downloadAsset(el.assetId, el.name)} />
        <IconButton icon={X} label={t('Close')} tooltip={false} size={30} iconSize={16} onClick={onClose} />
      </header>
      <div
        ref={(node) => {
          scroller.current = node;
          if (node && node.clientWidth !== room) setRoom(node.clientWidth);
        }}
        data-pages
        tabIndex={0}
        aria-label={t('Document pages')}
        className="relative min-h-0 flex-1 overflow-auto bg-bg outline-none"
      >
        {failed ? (
          <p className="grid h-full place-items-center text-small text-ink-2">{t('This PDF could not be displayed.')}</p>
        ) : !ratios ? (
          <p className="grid h-full place-items-center text-small text-ink-2" role="status">
            {t('Opening document…')}
          </p>
        ) : (
          <div className="flex w-max min-w-full flex-col gap-4 p-4">
            {ratios.map((ratio, i) => (
              <LazyPage key={i} assetId={el.assetId} page={i + 1} width={width} ratio={ratio} onVisible={setPage} />
            ))}
          </div>
        )}
      </div>
      {ratios && ratios.length > 1 && (
        <footer className="flex h-11 shrink-0 items-center justify-center gap-2 border-t border-line text-small text-ink-2">
          <label className="flex items-center gap-2">
            {t('Page')}
            <input
              key={page}
              className="field tnum h-7 w-14 text-center"
              inputMode="numeric"
              defaultValue={page}
              onKeyDown={(e) => {
                if (e.key === 'Enter') goTo(clamp(Math.round(Number(e.currentTarget.value)) || page, 1, ratios.length));
              }}
            />
          </label>
          / {ratios.length}
        </footer>
      )}
    </Dialog>
  );
}
