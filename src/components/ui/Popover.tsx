import { Popover as P } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

interface Props {
  trigger: ReactElement;
  children: ReactNode;
  label: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  width?: number | undefined;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Leaves focus (and the text selection) where it is. */
  keepFocus?: boolean;
  offset?: number;
}

export function Popover({
  trigger,
  children,
  label,
  side = 'bottom',
  align = 'center',
  width,
  open,
  onOpenChange,
  keepFocus = false,
  offset = 8,
}: Props) {
  return (
    <P.Root {...(open === undefined ? {} : { open })} {...(onOpenChange ? { onOpenChange } : {})}>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content
          className="material anim-pop z-[72] rounded-menu p-3"
          style={{ width, transformOrigin: 'var(--radix-popover-content-transform-origin)' }}
          side={side}
          align={align}
          sideOffset={offset}
          collisionPadding={10}
          aria-label={label}
          data-overlay-ui
          {...(keepFocus
            ? {
                onOpenAutoFocus: (e: Event) => e.preventDefault(),
                onCloseAutoFocus: (e: Event) => e.preventDefault(),
              }
            : {})}
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
