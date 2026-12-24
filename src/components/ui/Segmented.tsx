import type { LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { Tooltip } from './Tooltip';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface Props<T extends string> {
  label: string;
  value: T | null;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  /** Show icons alone, with the label as tooltip. */
  iconsOnly?: boolean;
  className?: string;
}

export function Segmented<T extends string>({ label, value, options, onChange, iconsOnly = false, className = '' }: Props<T>) {
  const root = useRef<HTMLDivElement>(null);
  const move = (event: React.KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next]!.value);
    root.current?.querySelectorAll('button')[next]?.focus();
  };
  const hasValue = options.some((o) => o.value === value);
  return (
    <div ref={root} className={`segmented ${className}`} role="radiogroup" aria-label={label}>
      {options.map(({ value: v, label: text, icon: Icon }, i) => {
        const button = (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === value}
            aria-label={text}
            tabIndex={v === value || (!hasValue && i === 0) ? 0 : -1}
            onClick={() => onChange(v)}
            onKeyDown={(e) => move(e, i)}
          >
            {Icon && <Icon size={15} strokeWidth={1.8} aria-hidden />}
            {!iconsOnly && text}
          </button>
        );
        return iconsOnly ? (
          <Tooltip key={v} label={text}>
            {button}
          </Tooltip>
        ) : (
          button
        );
      })}
    </div>
  );
}
