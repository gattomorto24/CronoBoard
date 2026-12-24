import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, Ref } from 'react';
import { Tooltip } from './Tooltip';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-quiet';
  icon?: LucideIcon;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant = 'secondary', icon: Icon, className = '', children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${variant} ${className}`} {...rest}>
      {Icon && <Icon size={15} strokeWidth={2} aria-hidden />}
      {children}
    </button>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  label: string;
  shortcut?: string | undefined;
  size?: number;
  iconSize?: number;
  active?: boolean | undefined;
  tooltip?: 'top' | 'right' | 'bottom' | 'left' | false;
  filled?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

export function IconButton({
  icon: Icon,
  label,
  shortcut,
  size,
  iconSize = 17,
  active,
  tooltip = 'bottom',
  filled = false,
  className = '',
  style,
  ...rest
}: IconButtonProps) {
  const button = (
    <button
      type="button"
      className={`icon-btn ${className}`}
      aria-label={label}
      data-active={active}
      style={size ? ({ '--size': `${size}px`, ...style } as React.CSSProperties) : style}
      {...rest}
    >
      <Icon size={iconSize} strokeWidth={1.8} fill={filled ? 'currentColor' : 'none'} aria-hidden />
    </button>
  );
  return tooltip ? (
    <Tooltip label={label} shortcut={shortcut} side={tooltip}>
      {button}
    </Tooltip>
  ) : (
    button
  );
}
