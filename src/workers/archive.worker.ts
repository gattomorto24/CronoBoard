/// <reference lib="webworker" />
import { unzipSync, zipSync, type Zippable } from 'fflate';

export type ArchiveRequest =
  | { kind: 'pack'; files: { path: string; data: Uint8Array; compress: boolean }[] }
  | { kind: 'unpack'; data: ArrayBuffer };

export type ArchiveResponse = { ok: true; zip?: Uint8Array; files?: Record<string, Uint8Array> } | { ok: false; reason: 'too-large' | 'unreadable' };

const MAX_FILES = 20_000;
const MAX_TOTAL = 1024 * 1024 * 1024;

const scope = self as unknown as DedicatedWorkerGlobalScope;
const reply = (message: ArchiveResponse, transfer: Transferable[] = []) => scope.postMessage(message, transfer);

scope.onmessage = ({ data: request }: MessageEvent<ArchiveRequest>) => {
  try {
    if (request.kind === 'pack') {
      const tree: Zippable = {};
      // Pictures and PDFs are compressed already; squeezing them again only costs time.
      for (const f of request.files) tree[f.path] = [f.data, { level: f.compress ? 6 : 0 }];
      const zip = zipSync(tree);
      return reply({ ok: true, zip }, [zip.buffer]);
    }
    let count = 0;
    let total = 0;
    let tooLarge = false;
    const files = unzipSync(new Uint8Array(request.data), {
      filter: (file) => {
        // Declared sizes are checked before anything is inflated, which stops zip bombs.
        count++;
        total += file.originalSize;
        if (count > MAX_FILES || total > MAX_TOTAL) tooLarge = true;
        return !tooLarge && /^(manifest\.json|workspace\.json|assets\.json|board\.json|boards\/[\w-]+\.json|assets\/[\w-]+)$/.test(file.name);
      },
    });
    if (tooLarge) return reply({ ok: false, reason: 'too-large' });
    reply({ ok: true, files }, [...new Set(Object.values(files).map((f) => f.buffer as ArrayBuffer))]);
  } catch (error) {
    console.warn(error);
    reply({ ok: false, reason: 'unreadable' });
  }
};
