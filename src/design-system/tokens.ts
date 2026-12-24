import type { BoardColor, ColorValue, FontFamily } from '@/types/model';

export type ResolvedTheme = 'light' | 'dark';

/**
 * Colours that board content can use. Tokens adapt to the theme, so a board made in
 * light mode still looks deliberate in dark mode. This table is the single source for
 * both the DOM (as `--c-*` custom properties) and the export renderer.
 */
export const CONTENT_COLORS = {
  light: {
    canvas: '#FAFAFC',
    ink: '#17171A',
    'ink-2': '#64646F',
    'ink-3': '#92929D',
    surface: '#FFFFFF',
    'surface-2': '#F0F0F3',
    line: '#DCDCE3',
    accent: '#3478F6',
    grid: '#DADAE1',
    gray: '#8E8E99',
    red: '#E5484D',
    orange: '#EE8A36',
    yellow: '#E0AB1F',
    green: '#30A46C',
    teal: '#22A29B',
    blue: '#3478F6',
    violet: '#7A66D9',
    pink: '#DE5490',
    'gray-soft': '#EFEFF3',
    'red-soft': '#FDEBEB',
    'orange-soft': '#FEEFE1',
    'yellow-soft': '#FCF3D6',
    'green-soft': '#E3F5EB',
    'teal-soft': '#DFF4F2',
    'blue-soft': '#E6EFFE',
    'violet-soft': '#EEEBFB',
    'pink-soft': '#FCE8F1',
  },
  dark: {
    canvas: '#17171A',
    ink: '#F5F5F7',
    'ink-2': '#A4A4AE',
    'ink-3': '#73737D',
    surface: '#202024',
    'surface-2': '#28282D',
    line: '#3A3A41',
    accent: '#5B96FF',
    grid: '#36363D',
    gray: '#8A8A95',
    red: '#F06469',
    orange: '#FF9F57',
    yellow: '#F0C04C',
    green: '#46C88A',
    teal: '#48C2BB',
    blue: '#5B96FF',
    violet: '#9C8BF0',
    pink: '#F27BAA',
    'gray-soft': '#2A2A30',
    'red-soft': '#3B2224',
    'orange-soft': '#3B2B1D',
    'yellow-soft': '#38311A',
    'green-soft': '#1D3529',
    'teal-soft': '#1B3534',
    'blue-soft': '#1F2D49',
    'violet-soft': '#2B2744',
    'pink-soft': '#3A2231',
  },
} as const satisfies Record<ResolvedTheme, Record<string, string>>;

export type ContentColorToken = keyof (typeof CONTENT_COLORS)['light'];

export const isColorToken = (value: string): value is ContentColorToken => Object.hasOwn(CONTENT_COLORS.light, value);
export const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

/** Colour for the DOM: tokens become custom properties so theme changes need no re-render. */
export const cssColor = (value: ColorValue) => (isColorToken(value) ? `var(--c-${value})` : value);

/** Concrete colour for canvas/SVG output. */
export const resolveColor = (value: ColorValue, theme: ResolvedTheme): string =>
  isColorToken(value) ? CONTENT_COLORS[theme][value] : value;

/** Syntax highlighting, shared by the live code block and exports. */
export const CODE_COLORS = {
  light: {
    keyword: '#B4336B',
    string: '#1F7A4D',
    number: '#9A5B0B',
    title: '#2459C4',
    type: '#0E7C86',
    comment: '#8A8A96',
    attr: '#7A4FC0',
    meta: '#64646F',
  },
  dark: {
    keyword: '#F58BB5',
    string: '#7FD6A6',
    number: '#F0B96A',
    title: '#8DB6FF',
    type: '#6CCFD3',
    comment: '#7C7C88',
    attr: '#C0A7F5',
    meta: '#A4A4AE',
  },
} as const satisfies Record<ResolvedTheme, Record<string, string>>;

export type CodeColor = keyof (typeof CODE_COLORS)['light'];

export const contentColorsCss = (['light', 'dark'] as const)
  .map((theme) => {
    const body = [
      ...Object.entries(CONTENT_COLORS[theme])
        .filter(([k]) => k !== 'accent')
        .map(([k, v]) => `--c-${k}:${v}`),
      ...Object.entries(CODE_COLORS[theme]).map(([k, v]) => `--hl-${k}:${v}`),
    ].join(';');
    return `:root[data-theme='${theme}'],[data-theme='${theme}'].theme-scope{${body};--c-accent:var(--accent)}`;
  })
  .join('\n');

/* ───────────── Palettes offered in the UI ───────────── */

export const STICKY_COLORS = [
  { name: 'Yellow', value: '#FFF1A8' },
  { name: 'Orange', value: '#FFE2C4' },
  { name: 'Pink', value: '#FFD6E5' },
  { name: 'Lavender', value: '#E8DEFF' },
  { name: 'Blue', value: '#D7E8FF' },
  { name: 'Green', value: '#D8F3DC' },
  { name: 'Neutral', value: '#ECECF0' },
] as const;

export const SOLID_SWATCHES: { name: string; value: ContentColorToken }[] = [
  { name: 'Ink', value: 'ink' },
  { name: 'Gray', value: 'gray' },
  { name: 'Red', value: 'red' },
  { name: 'Orange', value: 'orange' },
  { name: 'Yellow', value: 'yellow' },
  { name: 'Green', value: 'green' },
  { name: 'Teal', value: 'teal' },
  { name: 'Blue', value: 'blue' },
  { name: 'Violet', value: 'violet' },
  { name: 'Pink', value: 'pink' },
];

export const SOFT_SWATCHES: { name: string; value: ContentColorToken }[] = [
  { name: 'Surface', value: 'surface' },
  { name: 'Soft gray', value: 'gray-soft' },
  { name: 'Soft red', value: 'red-soft' },
  { name: 'Soft orange', value: 'orange-soft' },
  { name: 'Soft yellow', value: 'yellow-soft' },
  { name: 'Soft green', value: 'green-soft' },
  { name: 'Soft teal', value: 'teal-soft' },
  { name: 'Soft blue', value: 'blue-soft' },
  { name: 'Soft violet', value: 'violet-soft' },
  { name: 'Soft pink', value: 'pink-soft' },
];

export const BOARD_COLORS: BoardColor[] = ['blue', 'teal', 'green', 'yellow', 'orange', 'red', 'pink', 'gray'];

export const FONT_STACKS: Record<FontFamily, string> = {
  sans: "'Inter Variable', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "'Source Serif 4 Variable', 'Source Serif 4', Georgia, serif",
  mono: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace",
};
