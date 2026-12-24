import { describe, expect, it } from 'vitest';
import css from '@/styles/tokens.css?raw';

type Rgb = [number, number, number];

const rgb = (hex: string): Rgb => {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  return [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as Rgb;
};
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const over = (top: Rgb, alpha: number, below: Rgb) => top.map((v, i) => v * alpha + below[i]! * (1 - alpha)) as Rgb;

/** Hex variables declared in the first block whose selector contains `selector`. */
function block(selector: string): Record<string, Rgb> {
  const at = css.indexOf(selector);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\b/gi)].map((m) => [m[1]!, rgb(m[2]!)]));
}

const ACCENTS = ['blue', 'teal', 'green', 'orange', 'red', 'pink', 'graphite'];

describe.each([
  ['light', "", ":root {"],
  ['dark', ":root[data-theme='dark']", ":root[data-theme='dark'] {"],
])('%s theme', (_, prefix, base) => {
  const theme = block(base);
  const surfaces = ['bg', 'canvas', 'surface', 'surface-2'].map((name) => theme[name]!);

  it('text is readable on every surface', () => {
    for (const name of ['ink', 'ink-2', 'ink-3', 'danger-ink', 'success-ink', 'warning-ink']) {
      for (const surface of surfaces) expect(contrast(theme[name]!, surface), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(ACCENTS)('the %s accent is readable as text and behind text', (accent) => {
    const c = block(`${prefix || '\n:root'}[data-accent='${accent}'] {`);
    for (const surface of surfaces.slice(0, 3)) {
      for (const tint of [0.11, 0.18]) expect(contrast(c['accent-ink']!, over(c['accent']!, tint, surface))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c['on-accent']!, c['accent-fill']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c['on-accent']!, c['accent-hover']!)).toBeGreaterThanOrEqual(4.5);
    // Borders, focus rings and icons need 3:1.
    expect(contrast(c['accent']!, theme['surface']!)).toBeGreaterThanOrEqual(3);
  });
});
