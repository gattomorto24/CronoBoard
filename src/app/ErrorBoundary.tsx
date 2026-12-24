import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { t } from '@/lib/i18n';
import { autosaver } from '@/stores/editor';

/** Last resort: keeps pending work and offers a way back instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Interface error', error, info.componentStack);
    autosaver()?.emergencyFlush();
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="grid h-full place-items-center p-6" role="alert">
        <div className="max-w-sm text-center">
          <h1 className="tight text-section font-semibold">{t('Something went wrong')}</h1>
          <p className="mt-1.5 text-body text-ink-2">{t('Your boards are safe: they are stored in this browser. Reloading usually fixes this.')}</p>
          <p className="mt-3 rounded-control bg-surface-2 px-3 py-2 font-mono text-label break-words text-ink-2">{this.state.error.message}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button
              onClick={() => {
                location.hash = '#/';
                location.reload();
              }}
            >
              {t('Back to boards')}
            </Button>
            <Button variant="primary" onClick={() => location.reload()}>
              {t('Reload')}
            </Button>
          </div>
        </div>
      </main>
    );
  }
}
