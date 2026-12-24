import { downloadBlob } from '@/lib/download';
import { t } from '@/lib/i18n';
import { db } from '@/storage/db';
import { toast } from '@/stores/ui';
import type { Id } from '@/types/model';

/** Saves the untouched original file back to disk. */
export async function downloadAsset(assetId: Id, name: string): Promise<void> {
  const asset = await db.assets.get(assetId);
  if (!asset) {
    toast('error', t('The original file is no longer stored in this browser.'));
    return;
  }
  downloadBlob(asset.blob, name || asset.name);
}
