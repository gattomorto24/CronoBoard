import { Check, ChevronDown, Minus } from 'lucide-react';
import { Select as S, Slider as Sl, Switch as Sw } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { clamp, round } from '@/lib/math';

/* ───────────── Switch ───────────── */

export const Switch = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <Sw.Root className="switch" aria-label={label} checked={checked} onCheckedChange={onChange} />
);

/* ───────────── Slider ───────────── */

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  onCommit?: () => void;
}

export function Slider({ label, value, min, max, step = 1, onChange, onCommit }: SliderProps) {
  return (
    <Sl.Root
      className="slider"
      value={[clamp(value, min, max)]}
      min={min}
      max={max}
      step={step}
      onValueChange={([v]) => v !== undefined && onChange(v)}
      onValueCommit={() => onCommit?.()}
    >
      <Sl.Track className="slider-track">
        <Sl.Range className="slider-range" />
      </Sl.Track>
      <Sl.Thumb className="slider-thumb" aria-label={label} />
    </Sl.Root>
  );
}

/* ───────────── Select ───────────── */

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string; style?: React.CSSProperties }[];
  onChange: (value: T) => void;
  quiet?: boolean;
  className?: string;
}

export function Select<T extends string>({ label, value, options, onChange, quiet = false, className = '' }: SelectProps<T>) {
  return (
    <S.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <S.Trigger
        aria-label={label}
        className={`field flex items-center justify-between gap-2 text-left ${quiet ? 'field-quiet' : ''} ${className}`}
      >
        <span className="truncate">
          <S.Value />
        </span>
        <ChevronDown size={14} className="text-ink-3" aria-hidden />
      </S.Trigger>
      <S.Portal>
        <S.Content
          className="menu material anim-pop"
          position="popper"
          sideOffset={6}
          collisionPadding={8}
          style={{ minWidth: 'max(var(--radix-select-trigger-width), 140px)', maxHeight: 'min(var(--radix-select-content-available-height), 360px)' }}
        >
          <S.Viewport>
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="menu-item" style={o.style}>
                <S.ItemText>{o.label}</S.ItemText>
                <S.ItemIndicator className="ml-auto pl-3 text-accent-ink">
                  <Check size={14} />
                </S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

/* ───────────── Number field ───────────── */

interface NumberFieldProps {
  label: string;
  /** One or two characters shown inside the field; drag it to scrub. */
  prefix?: React.ReactNode;
  suffix?: string;
  /** `null` means the selection has mixed values. */
  value: number | null;
  min?: number;
  max?: number;
  step?: number;
  digits?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  onCommit?: () => void;
}

export function NumberField({
  label,
  prefix,
  suffix = '',
  value,
  min = -1e7,
  max = 1e7,
  step = 1,
  digits = 0,
  disabled = false,
  onChange,
  onCommit,
}: NumberFieldProps) {
  const display = value === null ? '' : `${round(value, digits)}${suffix}`;
  const [draft, setDraft] = useState<string | null>(null);
  const scrub = useRef<{ x: number; value: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const apply = (text: string) => {
    const parsed = Number.parseFloat(text.replace(',', '.'));
    if (Number.isFinite(parsed) && (value === null || round(parsed, digits) !== round(value, digits))) onChange(clamp(parsed, min, max));
    setDraft(null);
    onCommit?.();
  };
  const nudge = (direction: number, big: boolean) => {
    const next = clamp((value ?? 0) + direction * step * (big ? 10 : 1), min, max);
    onChange(next);
    setDraft(null);
  };

  return (
    <div className={`field field-quiet flex items-center gap-1.5 ${disabled ? 'opacity-45' : ''}`}>
      {prefix !== undefined && (
        <span
          className="no-select grid min-w-3.5 shrink-0 cursor-ew-resize touch-none place-items-center text-label text-ink-3"
          aria-hidden
          onPointerDown={(e) => {
            if (disabled || value === null) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            scrub.current = { x: e.clientX, value };
          }}
          onPointerMove={(e) => {
            if (!scrub.current) return;
            onChange(clamp(round(scrub.current.value + (e.clientX - scrub.current.x) * step, digits), min, max));
          }}
          onPointerUp={() => {
            if (scrub.current) onCommit?.();
            scrub.current = null;
          }}
        >
          {prefix}
        </span>
      )}
      <input
        ref={input}
        className="tnum w-full min-w-0 bg-transparent text-small outline-none"
        inputMode="decimal"
        aria-label={label}
        disabled={disabled}
        placeholder="–"
        value={draft ?? display}
        onFocus={(e) => {
          setDraft(display);
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => draft !== null && apply(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') input.current?.blur();
          else if (e.key === 'Escape') {
            setDraft(null);
            requestAnimationFrame(() => input.current?.blur());
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            nudge(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey);
          } else return;
          e.stopPropagation();
        }}
      />
    </div>
  );
}

/* ───────────── Checkbox ───────────── */

interface CheckboxProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  mixed?: boolean;
}

export const Checkbox = ({ label, checked, onChange, mixed = false, className = '', ...rest }: CheckboxProps) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    aria-label={label}
    className={`checkbox ${className}`}
    onClick={() => onChange(!checked)}
    {...rest}
  >
    {mixed ? <Minus size={12} strokeWidth={3} aria-hidden /> : <Check size={12} strokeWidth={3} aria-hidden />}
  </button>
);

/* ───────────── Inline rename ───────────── */

interface InlineTextProps {
  value: string;
  label: string;
  onCommit: (value: string) => void;
  onCancel?: () => void;
  className?: string;
}

/** Text input that mounts focused; Enter or blur saves, Escape cancels. */
export function InlineText({ value, label, onCommit, onCancel, className = '' }: InlineTextProps) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => ref.current?.select(), []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const next = ref.current?.value.trim() ?? '';
    if (save && next && next !== value) onCommit(next);
    else onCancel?.();
  };
  return (
    <input
      ref={ref}
      autoFocus
      defaultValue={value}
      aria-label={label}
      maxLength={200}
      className={className}
      onBlur={() => finish(true)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      }}
    />
  );
}
