import { reportError } from '@/features/boards/boardActions';
import { downloadBlob } from '@/lib/download';
import { fileName, formatBytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { setPreferences } from '@/stores/preferences';
import { toast } from '@/stores/ui';

export async function backupWorkspace(): Promise<boolean> {
  try {
    const { exportWorkspaceFile } = await import('@/features/import-export/archive');
    const blob = await exportWorkspaceFile();
    downloadBlob(blob, fileName(`CronoBoard ${new Date().toISOString().slice(0, 10)}`, 'cronoboard'));
    setPreferences({ lastBackupAt: Date.now() });
    toast('success', t('Backup saved to your downloads ({size}).', { size: formatBytes(blob.size) }));
    return true;
  } catch (error) {
    reportError(error, t('The backup could not be created.'));
    return false;
  }
}
