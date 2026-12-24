import { createElement, isPdf } from '@/features/elements/defaults';
import { entering } from '@/features/elements/ElementView';
import { formatBytes } from '@/lib/format';
import { t, tn } from '@/lib/i18n';
import { putAsset } from '@/storage/assets';
import { isQuotaError } from '@/storage/errors';
import { hasRoomFor } from '@/storage/quota';
import { change, nextZ, useEditor } from '@/stores/editor';
import { openDialog, toast } from '@/stores/ui';
import { useViewport } from '@/stores/viewport';
import type { BoardElement, Point } from '@/types/model';
import { inspectPdf } from './pdf';

const MAX_FILE = 200 * 1024 * 1024;

function imageSize(blob: Blob): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      // SVGs without intrinsic dimensions report 0.
      resolve({ w: img.naturalWidth || 480, h: img.naturalHeight || 360 });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      reject(new Error('unreadable-image'));
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

async function toElement(file: File, boardId: string): Promise<BoardElement> {
  if (file.type.startsWith('image/')) {
    const natural = await imageSize(file);
    const asset = await putAsset(file, file.name);
    const { width, height, zoom } = useViewport.getState();
    const fit = Math.min(1, (width * 0.5) / zoom / natural.w, (height * 0.6) / zoom / natural.h);
    return createElement('image', boardId, {
      assetId: asset.id,
      alt: file.name.replace(/\.[^.]+$/, ''),
      naturalW: natural.w,
      naturalH: natural.h,
      w: Math.max(48, natural.w * fit),
      h: Math.max(48 * (natural.h / natural.w), natural.h * fit),
    });
  }
  if (isPdf({ mime: file.type, name: file.name })) {
    const { pages, ratio } = await inspectPdf(file);
    const asset = await putAsset(file, file.name);
    return createElement('file', boardId, {
      assetId: asset.id,
      name: file.name,
      mime: 'application/pdf',
      size: file.size,
      pageCount: pages,
      w: 360,
      h: Math.round(360 * ratio) + 46,
    });
  }
  const asset = await putAsset(file, file.name);
  return createElement('file', boardId, {
    assetId: asset.id,
    name: file.name,
    mime: file.type || 'application/octet-stream',
    size: file.size,
  });
}

/** Stores files in this browser and lays them out around `at`. */
export async function addFiles(files: File[], at: Point): Promise<BoardElement[]> {
  const board = useEditor.getState().board;
  if (!board || !files.length) return [];
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (!(await hasRoomFor(total))) {
    toast('error', t('Not enough browser storage for {size}. Free some space and try again.', { size: formatBytes(total) }), {
      action: { label: t('Manage'), run: () => openDialog({ kind: 'settings', section: 'storage' }) },
    });
    return [];
  }
  const added: BoardElement[] = [];
  let failed = 0;
  let quota = false;
  for (const file of files) {
    if (file.size > MAX_FILE) {
      toast('warning', t('“{name}” is larger than {size} and was skipped.', { name: file.name, size: formatBytes(MAX_FILE) }));
      continue;
    }
    try {
      added.push(await toElement(file, board.id));
    } catch (error) {
      console.error('Could not add file', error);
      quota ||= isQuotaError(error);
      failed++;
    }
  }
  if (failed) {
    toast(
      'error',
      quota
        ? t('Your browser ran out of storage space. The file was not saved.')
        : tn(failed, '{n} file could not be read.', '{n} files could not be read.'),
    );
  }
  // The board may have been closed while a large file was being processed.
  if (!added.length || useEditor.getState().board?.id !== board.id) return [];

  const gap = 24;
  const columns = Math.ceil(Math.sqrt(added.length));
  let x = 0;
  let y = 0;
  let row = 0;
  added.forEach((el, i) => {
    if (i && i % columns === 0) {
      x = 0;
      y += row + gap;
      row = 0;
    }
    el.x = x;
    el.y = y;
    x += el.w + gap;
    row = Math.max(row, el.h);
  });
  const w = Math.max(...added.map((el) => el.x + el.w));
  const h = Math.max(...added.map((el) => el.y + el.h));
  const z = nextZ();
  added.forEach((el, i) => {
    el.x += at.x - w / 2;
    el.y += at.y - h / 2;
    el.z = z + i;
    entering.add(el.id);
  });
  change(added, { select: added.map((el) => el.id) });
  return added;
}
