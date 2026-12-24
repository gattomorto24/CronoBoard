import type * as PdfJsModule from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { db } from '@/storage/db';
import type { Id } from '@/types/model';
import { registerPdfRelease } from './pdfRelease';

type PdfJs = typeof PdfJsModule;
let library: Promise<PdfJs> | null = null;

/** PDF.js is over a megabyte: it is only fetched when a board contains a PDF. */
function loadPdfJs(): Promise<PdfJs> {
  library ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(
    ([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    },
  );
  return library;
}

const asset = (path: string) => new URL(`pdfjs/${path}/`, document.baseURI).href;

async function open(blob: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfJs();
  return pdfjs.getDocument({
    data: await blob.arrayBuffer(),
    cMapUrl: asset('cmaps'),
    standardFontDataUrl: asset('standard_fonts'),
    wasmUrl: asset('wasm'),
    iccUrl: asset('iccs'),
    enableXfa: false,
  }).promise;
}

const documents = new Map<Id, Promise<PDFDocumentProxy>>();

export function getPdf(assetId: Id): Promise<PDFDocumentProxy> {
  let doc = documents.get(assetId);
  if (!doc) {
    doc = db.assets.get(assetId).then((a) => {
      if (!a) throw new Error('missing-asset');
      return open(a.blob);
    });
    // A failed load should be retried next time instead of being remembered.
    doc.catch(() => documents.delete(assetId));
    documents.set(assetId, doc);
  }
  return doc;
}

export interface PdfInfo {
  pages: number;
  /** Height / width of the first page. */
  ratio: number;
}

export async function inspectPdf(blob: Blob): Promise<PdfInfo> {
  const doc = await open(blob);
  const viewport = (await doc.getPage(1)).getViewport({ scale: 1 });
  const info = { pages: doc.numPages, ratio: viewport.height / viewport.width };
  void doc.loadingTask.destroy();
  return info;
}

const CACHE_LIMIT = 24;
const cache = new Map<string, HTMLCanvasElement>();
const pending = new Map<string, Promise<HTMLCanvasElement>>();

/** Page rendered at (roughly) `width` device pixels. Results are cached, least recently used first out. */
export function renderPdfPage(assetId: Id, page: number, width: number): Promise<HTMLCanvasElement> {
  const target = Math.min(3000, Math.max(160, Math.ceil(width / 200) * 200));
  const key = `${assetId}:${page}:${target}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return Promise.resolve(hit);
  }
  const running = pending.get(key);
  if (running) return running;
  const job = (async () => {
    const doc = await getPdf(assetId);
    const p = await doc.getPage(Math.min(Math.max(1, page), doc.numPages));
    const base = p.getViewport({ scale: 1 });
    const viewport = p.getViewport({ scale: target / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await p.render({ canvas, viewport, background: '#ffffff' }).promise;
    cache.set(key, canvas);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    return canvas;
  })().finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

registerPdfRelease(() => {
  for (const doc of documents.values()) {
    doc.then((d) => d.loadingTask.destroy()).catch(() => undefined);
  }
  documents.clear();
  cache.clear();
});
