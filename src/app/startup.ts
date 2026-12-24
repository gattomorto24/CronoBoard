import { contentColorsCss } from '@/design-system/tokens';
import { newBoard } from '@/features/boards/boardActions';
import { refreshThumbnail } from '@/features/boards/thumbnails';
import { t } from '@/lib/i18n';
import { createBoard } from '@/storage/boards';
import { db } from '@/storage/db';
import { ensureWorkspace } from '@/storage/folders';
import { recoverJournals } from '@/storage/journal';
import { requestPersistence } from '@/storage/quota';
import { initPreferences, usePreferences } from '@/stores/preferences';
import { toast } from '@/stores/ui';
import { navigate, parseRoute } from './router';

async function addWelcomeBoard(): Promise<void> {
  const { welcomeBoard } = await import('@/features/templates/welcome');
  const content = await welcomeBoard();
  const board = await createBoard({ name: t('Welcome to CronoBoard'), color: 'blue', canvas: usePreferences.getState().canvas, elements: content });
  void refreshThumbnail(board.id);
}

/** Everything that has to happen before the first screen. */
export async function startup(): Promise<void> {
  const style = document.createElement('style');
  style.textContent = contentColorsCss;
  document.head.append(style);

  await db.open();
  await initPreferences();
  const firstRun = await ensureWorkspace(t);
  const recovered = await recoverJournals();
  if (firstRun) await addWelcomeBoard().catch((e: unknown) => console.warn('Welcome board not created', e));
  if (recovered.length) {
    recovered.forEach((id) => void refreshThumbnail(id));
    toast('success', t('Changes from an interrupted session were recovered.'));
  }

  const route = parseRoute(location.hash);
  if (route.page === 'new') {
    navigate({ page: 'home' }, { replace: true });
    await newBoard();
  } else if (route.page === 'home' && !location.hash.replace(/^#\/?/, '')) {
    const { startup: mode, lastBoardId, onboarded } = usePreferences.getState();
    const last = onboarded && mode === 'last-board' && lastBoardId ? await db.boards.get(lastBoardId) : undefined;
    if (last && !last.trashedAt) navigate({ page: 'board', id: last.id }, { replace: true });
  }

  // Asks the browser not to evict the data. Some browsers decide silently, others show a prompt.
  if (usePreferences.getState().onboarded) void requestPersistence().catch(() => false);
}
