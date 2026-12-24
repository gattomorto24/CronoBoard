import { t } from '@/lib/i18n';
import { autosaver } from '@/stores/editor';
import { toast } from '@/stores/ui';

/**
 * Offline support. A new version is downloaded in the background and only takes over
 * when the user says so, never in the middle of an edit.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;

  const offer = (worker: ServiceWorker) =>
    toast('info', t('A new version of CronoBoard is ready.'), {
      id: 'app-update',
      duration: Infinity,
      action: {
        label: t('Update'),
        run: () => {
          reloading = true;
          void Promise.resolve(autosaver()?.flush()).then(() => worker.postMessage('activate-update'));
        },
      },
    });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then(
    (registration) => {
      if (registration.waiting && hadController) offer(registration.waiting);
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
