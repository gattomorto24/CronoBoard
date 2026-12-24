import { it } from './it';

export type Language = 'en' | 'it';

const dictionaries: Record<Language, Readonly<Record<string, string>> | null> = { en: null, it };

let current: Language = 'en';

export const resolveLanguage = (setting: 'system' | Language): Language => {
  if (setting !== 'system') return setting;
  return (globalThis.navigator?.language ?? 'en').toLowerCase().startsWith('it') ? 'it' : 'en';
};

/** The app re-mounts when the language changes, so `t` can stay a plain function. */
export function setLanguage(language: Language): void {
  current = language;
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

export const getLanguage = () => current;

/** English source text is the key. `{name}` placeholders are filled from `vars`. */
export function t(source: string, vars?: Record<string, string | number>): string {
  const text = dictionaries[current]?.[source] ?? source;
  return vars ? text.replace(/\{(\w+)\}/g, (whole, key: string) => String(vars[key] ?? whole)) : text;
}

/** `tn(3, '{n} board', '{n} boards')` */
export const tn = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n });
