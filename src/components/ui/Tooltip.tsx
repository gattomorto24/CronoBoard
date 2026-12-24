import { Tooltip as T } from 'radix-ui';
import type { ReactElement } from 'react';
import { Kbd } from './Kbd';

export const TooltipProvider = ({ children }: { children: React.ReactNode }) => (
  <T.Provider delayDuration={450} skipDelayDuration={200}>
    {children}
  </T.Provider>
);

interface Props {
  label: string;
  shortcut?: string | undefined;
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined;
  children: ReactElement;
}

export function Tooltip({ label, shortcut, side = 'bottom', children }: Props) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content className="tooltip" side={side} sideOffset={8} collisionPadding={8}>
          {label}
          {shortcut && <Kbd keys={shortcut} />}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
