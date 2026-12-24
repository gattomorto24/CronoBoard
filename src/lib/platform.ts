const nav = globalThis.navigator as Navigator | undefined;

export const IS_APPLE = /mac|iphone|ipad|ipod/i.test(nav?.platform ?? '') || /mac os/i.test(nav?.userAgent ?? '');

const SYMBOLS: Record<string, [apple: string, other: string]> = {
  Mod: ['⌘', 'Ctrl'],
  Shift: ['⇧', 'Shift'],
  Alt: ['⌥', 'Alt'],
  Delete: ['⌫', 'Del'],
  Enter: ['↩', 'Enter'],
  Escape: ['Esc', 'Esc'],
  Space: ['Space', 'Space'],
  Up: ['↑', '↑'],
  Down: ['↓', '↓'],
  Left: ['←', '←'],
  Right: ['→', '→'],
};

/** `Mod+Shift+Z` → `['⌘', '⇧', 'Z']` or `['Ctrl', 'Shift', 'Z']` */
export const shortcutKeys = (shortcut: string): string[] =>
  (shortcut === '+' ? ['+'] : shortcut.split('+')).map((k) => SYMBOLS[k]?.[IS_APPLE ? 0 : 1] ?? k);

export const shortcutText = (shortcut: string) => shortcutKeys(shortcut).join(IS_APPLE ? '' : '+');

export const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLInputElement) return !['checkbox', 'radio', 'range', 'button', 'color'].includes(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
};
