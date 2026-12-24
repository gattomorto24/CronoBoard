import { Button } from '@/components/ui/Button';
import { t } from '@/lib/i18n';

/** Shown when the browser refuses to open its database, e.g. in some private modes. */
export function StartupError({ error }: { error: unknown }) {
  return (
    <main className="grid h-full place-items-center p-6" role="alert">
      <div className="max-w-md text-center">
        <h1 className="tight text-section font-semibold">{t('CronoBoard cannot reach this browser’s storage')}</h1>
        <p className="mt-1.5 text-body text-ink-2">
          {t('Boards are kept in the browser itself, so storage has to be available. Private windows and strict cookie settings can block it. Nothing has been deleted.')}
        </p>
        <p className="mt-3 rounded-control bg-surface-2 px-3 py-2 font-mono text-label break-words text-ink-2">{error instanceof Error ? `${error.name}: ${error.message}` : String(error)}</p>
        <Button variant="primary" className="mt-5" onClick={() => location.reload()}>
          {t('Try again')}
        </Button>
      </div>
    </main>
  );
}
