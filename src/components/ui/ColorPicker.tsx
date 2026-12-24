import { Ban, Check, Pipette } from 'lucide-react';
import { useRef, useState } from 'react';
import { hexToHsv, hsvToHex, parseHex, readableInk, type Hsv } from '@/design-system/color';
import { cssColor, isColorToken, resolveColor } from '@/design-system/tokens';
import { t } from '@/lib/i18n';
import { clamp } from '@/lib/math';
import { usePreferences } from '@/stores/preferences';
import type { ColorValue } from '@/types/model';
import { Popover } from './Popover';
import { Tooltip } from './Tooltip';

export interface Swatch {
  name: string;
  value: ColorValue;
}

interface PickerProps {
  value: ColorValue | null;
  swatches: readonly (readonly Swatch[])[];
  /** Offers "None" (or "Automatic" for text). */
  nullLabel?: string | undefined;
  onChange: (value: ColorValue | null) => void;
  onCommit?: (() => void) | undefined;
}

declare global {
  interface Window {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
  }
}

export function SwatchButton({
  swatch,
  selected,
  onSelect,
  size = 24,
}: {
  swatch: Swatch;
  selected: boolean;
  onSelect: () => void;
  size?: number;
}) {
  const theme = usePreferences((s) => s.resolvedTheme);
  return (
    <Tooltip label={t(swatch.name)} side="top">
      <button
        type="button"
        aria-label={t(swatch.name)}
        aria-pressed={selected}
        className="grid shrink-0 place-items-center rounded-full transition-transform duration-100 hover:scale-110 active:scale-95"
        style={{
          width: size,
          height: size,
          background: cssColor(swatch.value),
          boxShadow: selected
            ? 'inset 0 0 0 1px rgb(128 128 140 / .28), 0 0 0 2px var(--surface), 0 0 0 3.5px var(--accent)'
            : 'inset 0 0 0 1px rgb(128 128 140 / .28)',
          color: readableInk(resolveColor(swatch.value, theme)),
        }}
        onClick={onSelect}
      >
        {selected && <Check size={12} strokeWidth={3} aria-hidden />}
      </button>
    </Tooltip>
  );
}

function drag(handler: (px: number, py: number) => void, onEnd?: () => void) {
  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    handler(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
  };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      at(e);
    },
    onPointerMove: (e: React.PointerEvent) => e.buttons && at(e),
    onPointerUp: () => onEnd?.(),
  };
}

export function ColorPicker({ value, swatches, nullLabel, onChange, onCommit }: PickerProps) {
  const theme = usePreferences((s) => s.resolvedTheme);
  const hex = value ? resolveColor(value, theme) : '#8E8E99';
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(hex));
  const [draft, setDraft] = useState<string | null>(null);
  const lastEmitted = useRef<string | null>(null);

  // Follow outside changes, but keep the hue while dragging through greys.
  const current = lastEmitted.current === hex ? hsv : hexToHsv(hex);
  const emit = (next: Hsv) => {
    const color = hsvToHex(next);
    lastEmitted.current = color;
    setHsv(next);
    onChange(color);
  };
  const pick = (color: string) => {
    lastEmitted.current = null;
    onChange(color);
    onCommit?.();
  };
  const arrows = (e: React.KeyboardEvent, apply: (dx: number, dy: number) => void) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const map: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const d = map[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    apply(...d);
  };

  return (
    <div className="flex w-[228px] flex-col gap-3">
      {swatches.map((row, i) => (
        <div key={i} className="grid grid-cols-7 justify-items-center gap-x-1 gap-y-2">
          {i === 0 && nullLabel && (
            <Tooltip label={nullLabel} side="top">
              <button
                type="button"
                aria-label={nullLabel}
                aria-pressed={value === null}
                className="grid size-6 place-items-center rounded-full border border-line-strong text-ink-3 hover:text-ink"
                style={value === null ? { boxShadow: '0 0 0 2px var(--surface), 0 0 0 3.5px var(--accent)' } : undefined}
                onClick={() => {
                  onChange(null);
                  onCommit?.();
                }}
              >
                <Ban size={13} aria-hidden />
              </button>
            </Tooltip>
          )}
          {row.map((s) => (
            <SwatchButton key={s.value} swatch={s} selected={s.value === value} onSelect={() => pick(s.value)} />
          ))}
        </div>
      ))}
      <div
        className="relative h-[120px] touch-none rounded-control"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${current.h} 100% 50%)`,
        }}
        role="slider"
        tabIndex={0}
        aria-label={t('Saturation and brightness')}
        aria-valuenow={Math.round(current.s * 100)}
        aria-valuetext={`${Math.round(current.s * 100)}%, ${Math.round(current.v * 100)}%`}
        onKeyDown={(e) => arrows(e, (dx, dy) => emit({ ...current, s: clamp(current.s + dx, 0, 1), v: clamp(current.v + dy, 0, 1) }))}
        {...drag((x, y) => emit({ ...current, s: x, v: 1 - y }), onCommit)}
      >
        <span
          className="pointer-events-none absolute size-3.5 -translate-1/2 rounded-full border-2 border-[#fff] shadow-[0_0_0_1px_rgb(0_0_0/.25)]"
          style={{ left: `${current.s * 100}%`, top: `${(1 - current.v) * 100}%`, background: hex }}
        />
      </div>
      <div
        className="relative h-3 touch-none rounded-full"
        style={{ background: 'linear-gradient(to right,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)' }}
        role="slider"
        tabIndex={0}
        aria-label={t('Hue')}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(current.h)}
        onKeyDown={(e) => arrows(e, (dx) => emit({ ...current, h: clamp(current.h + dx * 100, 0, 359) }))}
        {...drag((x) => emit({ ...current, h: Math.min(359, x * 360) }), onCommit)}
      >
        <span
          className="pointer-events-none absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-[#fff] shadow-[0_0_0_1px_rgb(0_0_0/.25)]"
          style={{ left: `${(current.h / 360) * 100}%`, background: `hsl(${current.h} 100% 50%)` }}
        />
      </div>
      <div className="flex items-center gap-2">
        <span
          className="size-8 shrink-0 rounded-control"
          style={{ background: value ? cssColor(value) : 'transparent', boxShadow: 'inset 0 0 0 1px rgb(128 128 140 / .28)' }}
          aria-hidden
        />
        <input
          className="field field-quiet font-mono uppercase"
          aria-label={t('Hex colour')}
          value={draft ?? (value ? hex : '')}
          placeholder={nullLabel ?? ''}
          spellCheck={false}
          onChange={(e) => {
            setDraft(e.target.value);
            const parsed = parseHex(e.target.value);
            if (parsed && e.target.value.replace('#', '').length === 6) onChange(parsed);
          }}
          onBlur={(e) => {
            const parsed = parseHex(e.target.value);
            if (draft !== null && parsed && parsed !== hex) pick(parsed);
            setDraft(null);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        {window.EyeDropper && (
          <Tooltip label={t('Pick from screen')} side="top">
            <button
              type="button"
              className="icon-btn"
              aria-label={t('Pick from screen')}
              onClick={() => {
                // Rejects when the user presses Escape, which is a normal way out.
                new window.EyeDropper!().open().then((r) => pick(parseHex(r.sRGBHex) ?? hex), () => undefined);
              }}
            >
              <Pipette size={16} strokeWidth={1.8} aria-hidden />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

const nameOf = (value: ColorValue, swatches: PickerProps['swatches']) => {
  const known = swatches.flat().find((s) => s.value === value);
  if (known) return t(known.name);
  return isColorToken(value) ? value : value.toUpperCase();
};

interface FieldProps extends PickerProps {
  label: string;
  mixed?: boolean;
  side?: 'left' | 'bottom' | 'top';
}

/** Inspector row: swatch, name, and the full picker in a popover. */
export function ColorField({ label, mixed = false, side = 'left', ...picker }: FieldProps) {
  const { value, swatches, nullLabel, onCommit } = picker;
  return (
    <Popover
      label={label}
      side={side}
      align="start"
      offset={12}
      onOpenChange={(open) => !open && onCommit?.()}
      trigger={
        <button type="button" aria-label={label} className="field field-quiet flex items-center gap-2 text-left">
          <span
            className="grid size-4 shrink-0 place-items-center rounded-full"
            style={{ background: value ? cssColor(value) : 'transparent', boxShadow: 'inset 0 0 0 1px rgb(128 128 140 / .4)' }}
          >
            {!value && <Ban size={16} className="text-ink-3" aria-hidden />}
          </span>
          <span className="truncate">{mixed ? t('Mixed') : value ? nameOf(value, swatches) : nullLabel}</span>
        </button>
      }
    >
      <ColorPicker {...picker} />
    </Popover>
  );
}
