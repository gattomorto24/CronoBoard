import { create } from 'zustand';
import type { ResolvedTheme } from '@/design-system/tokens';
import { resolveLanguage, setLanguage } from '@/lib/i18n';
import { DEFAULT_PREFERENCES, loadPreferences, mirrorBootPreferences, savePreferences } from '@/storage/preferences';
import type { UserPreferences } from '@/types/model';

interface PreferencesState extends UserPreferences {
  resolvedTheme: ResolvedTheme;
}

const systemDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
const resolveTheme = (mode: UserPreferences['theme']): ResolvedTheme =>
  mode === 'system' ? (systemDark?.matches ? 'dark' : 'light') : mode;

export const usePreferences = create<PreferencesState>(() => ({
  ...DEFAULT_PREFERENCES,
  resolvedTheme: resolveTheme('system'),
}));

const persisted = (state: PreferencesState): UserPreferences => {
  const { resolvedTheme: _, ...value } = state;
  return value;
};

function applyToDocument(state: PreferencesState): void {
  const root = document.documentElement;
  root.dataset['theme'] = state.resolvedTheme;
  root.dataset['accent'] = state.accent;
  root.dataset['density'] = state.density;
  root.dataset['motion'] = state.motion;
  const lang = resolveLanguage(state.language);
  setLanguage(lang);
  mirrorBootPreferences(persisted(state), lang);
}

export async function initPreferences(): Promise<void> {
  const value = await loadPreferences();
  usePreferences.setState({ ...value, resolvedTheme: resolveTheme(value.theme) });
  applyToDocument(usePreferences.getState());
  systemDark?.addEventListener('change', () => {
    if (usePreferences.getState().theme === 'system') setPreferences({});
  });
}

export function setPreferences(patch: Partial<UserPreferences>): void {
  const before = usePreferences.getState();
  const theme = patch.theme ?? before.theme;
  usePreferences.setState({ ...patch, resolvedTheme: resolveTheme(theme) });
  applyToDocument(usePreferences.getState());
  savePreferences(persisted(usePreferences.getState())).catch((error: unknown) =>
    console.warn('Preferences could not be saved', error),
  );
}

export const prefersReducedMotion = () =>
  usePreferences.getState().motion === 'reduced' ||
  (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
