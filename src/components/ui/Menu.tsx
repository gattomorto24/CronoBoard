import { Check, ChevronRight, type LucideIcon } from 'lucide-react';
import { ContextMenu, DropdownMenu } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import { Kbd } from './Kbd';

export type MenuEntry =
  | {
      type?: 'item';
      label: string;
      icon?: LucideIcon | undefined;
      /** Replaces the icon, e.g. with a colour swatch. */
      leading?: ReactNode;
      shortcut?: string | undefined;
      danger?: boolean;
      disabled?: boolean;
      checked?: boolean;
      onSelect: () => void;
    }
  | { type: 'separator' }
  | { type: 'label'; label: string }
  | { type: 'sub'; label: string; icon?: LucideIcon; disabled?: boolean; items: MenuEntry[] };

type Primitives = typeof DropdownMenu | typeof ContextMenu;

function Entries({ items, ui }: { items: MenuEntry[]; ui: Primitives }) {
  // Both primitives expose the same parts; the union type just cannot express it.
  const P = ui as typeof DropdownMenu;
  return items.map((entry, i) => {
    if (entry.type === 'separator') return <P.Separator key={i} className="menu-separator" />;
    if (entry.type === 'label') {
      return (
        <P.Label key={i} className="menu-label">
          {entry.label}
        </P.Label>
      );
    }
    if (entry.type === 'sub') {
      return (
        <P.Sub key={i}>
          <P.SubTrigger className="menu-item" disabled={entry.disabled ?? false}>
            {entry.icon && <entry.icon size={15} strokeWidth={1.8} aria-hidden />}
            {entry.label}
            <ChevronRight size={14} className="ml-auto" aria-hidden />
          </P.SubTrigger>
          <P.Portal>
            <P.SubContent className="menu material anim-pop" sideOffset={4} alignOffset={-6} collisionPadding={8}>
              <Entries items={entry.items} ui={ui} />
            </P.SubContent>
          </P.Portal>
        </P.Sub>
      );
    }
    const { icon: Icon, leading, label, shortcut, danger, disabled, checked, onSelect } = entry;
    const body = (
      <>
        {leading ?? (Icon && <Icon size={15} strokeWidth={1.8} aria-hidden />)}
        <span className="truncate">{label}</span>
        {shortcut && <Kbd keys={shortcut} />}
        {checked && <Check size={15} className="ml-auto" aria-hidden />}
      </>
    );
    return checked === undefined ? (
      <P.Item key={i} className="menu-item" data-danger={danger} disabled={disabled ?? false} onSelect={onSelect}>
        {body}
      </P.Item>
    ) : (
      <P.CheckboxItem key={i} className="menu-item" checked={checked} disabled={disabled ?? false} onSelect={onSelect}>
        {body}
      </P.CheckboxItem>
    );
  });
}

interface MenuProps {
  trigger: ReactElement;
  items: MenuEntry[] | (() => MenuEntry[]);
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  onOpenChange?: (open: boolean) => void;
}

export function Menu({ trigger, items, align = 'start', side = 'bottom', onOpenChange }: MenuProps) {
  return (
    <DropdownMenu.Root modal={false} {...(onOpenChange ? { onOpenChange } : {})}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="menu material anim-pop"
          align={align}
          side={side}
          sideOffset={6}
          collisionPadding={8}
          onClick={(e) => e.stopPropagation()}
        >
          <LazyEntries items={items} ui={DropdownMenu} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Items are computed when the menu opens, so they always reflect the current selection. */
const LazyEntries = ({ items, ui }: { items: MenuProps['items']; ui: Primitives }) => (
  <Entries items={typeof items === 'function' ? items() : items} ui={ui} />
);

export function ContextMenuArea({
  children,
  items,
  disabled = false,
}: {
  children: ReactElement;
  items: MenuProps['items'];
  disabled?: boolean;
}) {
  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild disabled={disabled}>
        {children}
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="menu material anim-pop" collisionPadding={8} onClick={(e) => e.stopPropagation()}>
          <LazyEntries items={items} ui={ContextMenu} />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
