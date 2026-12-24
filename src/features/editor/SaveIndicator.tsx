import { AlertCircle, Check, CloudOff, LoaderCircle } from 'lucide-react';
import { t } from '@/lib/i18n';
import { autosaver, useEditor } from '@/stores/editor';
import { useUi } from '@/stores/ui';

/** Mirrors the autosaver: "saved" only ever appears after the browser confirmed the write. */
export function SaveIndicator() {
  const status = useEditor((s) => s.saveStatus);
  const error = useEditor((s) => s.saveError);
  const online = useUi((s) => s.online);
  const base = 'flex items-center gap-1.5 text-label whitespace-nowrap';
  if (status === 'error') {
    return (
      <button
        type="button"
        className={`${base} rounded-sm px-1.5 py-1 font-medium text-danger-ink hover:bg-hover`}
        title={error === 'quota' ? t('Browser storage is full') : t('The browser refused to write the data')}
        onClick={() => void autosaver()?.flush()}
      >
        <AlertCircle size={14} aria-hidden />
        {t('Save failed')}
        <span className="underline max-md:hidden">{t('Retry')}</span>
      </button>
    );
  }
  if (status === 'saving') {
    return (
      <span className={`${base} text-ink-2`} role="status">
        <LoaderCircle size={14} className="animate-[spin_900ms_linear_infinite]" aria-hidden />
        <span className="max-md:sr-only">{t('Saving…')}</span>
      </span>
    );
  }
  if (!online) {
    return (
      <span className={`${base} text-ink-2`} role="status" title={t('You are offline. Everything is saved on this device.')}>
        <CloudOff size={14} aria-hidden />
        <span className="max-md:sr-only">{t('Offline')}</span>
      </span>
    );
  }
  return (
    <span className={`${base} text-ink-2`} role="status">
      <Check size={14} className="text-success" strokeWidth={2.4} aria-hidden />
      <span className="max-md:sr-only">{t('All changes saved')}</span>
    </span>
  );
}
