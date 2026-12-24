import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { IconButton } from './Button';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  width?: number;
  /** Hides the built-in header; the title stays available to screen readers. */
  bare?: boolean;
  sheet?: boolean;
  className?: string;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, description, width = 440, bare = false, sheet = true, className = '', children }: Props) {
  return (
    <D.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <D.Portal>
        <D.Overlay className="scrim anim-fade" />
        <D.Content
          className={`dialog anim-dialog ${className}`}
          style={{ '--dialog-w': `${width}px` } as React.CSSProperties}
          data-sheet={sheet}
          onOpenAutoFocus={(e) => {
            // Fields with autoFocus already have it. Otherwise the dialog itself, not its close button.
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus({ preventScroll: true });
          }}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          {bare ? (
            <D.Title className="sr-only">{title}</D.Title>
          ) : (
            <header className="flex items-start gap-4 px-5 pt-5 pb-3">
              <div className="min-w-0 flex-1">
                <D.Title className="tight text-[16px] leading-6 font-semibold">{title}</D.Title>
                {description && <D.Description className="mt-1 text-small text-ink-2">{description}</D.Description>}
              </div>
              <IconButton icon={X} label={t('Close')} tooltip={false} size={28} iconSize={16} className="-mt-0.5 -mr-1.5" onClick={onClose} />
            </header>
          )}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export const DialogFooter = ({ children }: { children: ReactNode }) => (
  <footer className="flex flex-wrap items-center justify-end gap-2 px-5 pt-3 pb-5">{children}</footer>
);
