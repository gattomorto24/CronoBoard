import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { t } from '@/lib/i18n';
import { dismissToast, useUi, type Toast } from '@/stores/ui';

const ICONS = { success: CheckCircle2, info: Info, warning: AlertTriangle, error: XCircle };
const TONES = { success: 'text-success', info: 'text-accent', warning: 'text-warning', error: 'text-danger' };

function ToastCard({ toast }: { toast: Toast }) {
  const [held, setHeld] = useState(false);
  const Icon = ICONS[toast.tone];
  useEffect(() => {
    if (held || !Number.isFinite(toast.duration)) return;
    const timer = setTimeout(() => dismissToast(toast.id), toast.duration);
    return () => clearTimeout(timer);
  }, [held, toast]);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2, ease: [0.22, 0.8, 0.3, 1] }}
      className="material pointer-events-auto flex max-w-[min(420px,calc(100vw-32px))] items-center gap-2.5 rounded-menu py-2 pr-2 pl-3 text-small"
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <Icon size={17} strokeWidth={2} className={TONES[toast.tone]} aria-hidden />
      <span className="min-w-0 flex-1 py-0.5">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="btn btn-ghost h-7 px-2 text-accent-ink"
          onClick={() => {
            toast.action!.run();
            dismissToast(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        className="icon-btn"
        style={{ '--size': '26px' } as React.CSSProperties}
        aria-label={t('Dismiss')}
        onClick={() => dismissToast(toast.id)}
      >
        <X size={14} aria-hidden />
      </button>
    </motion.li>
  );
}

export function Toaster() {
  const toasts = useUi((s) => s.toasts);
  return (
    <ol
      className="pointer-events-none fixed inset-x-0 z-[80] flex flex-col items-center gap-2 px-4"
      style={{ bottom: 'calc(88px + env(safe-area-inset-bottom))' }}
      aria-label={t('Notifications')}
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((x) => (
          <ToastCard key={x.id} toast={x} />
        ))}
      </AnimatePresence>
    </ol>
  );
}
