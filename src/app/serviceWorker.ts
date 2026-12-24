import { t } from '@/lib/i18n';
import { autosaver } from '@/stores/editor';
import { toast } from '@/stores/ui';

/**
 * Offline support. A new version is downloaded in the background and only takes over
 * when the user says so, never in the middle of an edit.
 */
export function registerServiceWorker(): void {
  // The app has started, so `boot.js` may repair a stale copy again next time.
  try {
    sessionStorage.removeItem('cronoboard:reloaded');
  } catch {
    /* Storage can be blocked. */
  }
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  let controlled = !!navigator.serviceWorker.controller;

  const offer = (worker: ServiceWorker) =>
    toast('info', t('A new version of CronoBoard is ready.'), {
      id: 'app-update',
      duration: Infinity,
      action: {
        label: t('Update'),
        run: () => {
          void Promise.resolve(autosaver()?.flush()).then(() => worker.postMessage('activate-update'));
        },
      },
    });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first controller belongs to this very version. Any later one replaces the files this
    // tab was loaded from, so every open tab saves and moves to the new version together.
    if (controlled) void Promise.resolve(autosaver()?.flush()).finally(() => location.reload());
    controlled = true;
  });
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then(
    (registration) => {
      if (registration.waiting && controlled) offer(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const next = registration.installing;
        next?.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) offer(next);
        });
      });
      // Long-lived tabs look for updates now and then.
      setInterval(() => void registration.update().catch(() => undefined), 60 * 60_000);
    },
    (error: unknown) => console.warn('Offline support is unavailable', error),
  );
}
