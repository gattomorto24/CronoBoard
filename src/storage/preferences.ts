import type { UserPreferences } from '@/types/model';
import { db } from './db';
import { DEFAULT_CANVAS } from './schema/validate';

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'system',
  startup: 'home',
  theme: 'system',
  accent: 'blue',
  density: 'comfortable',
  motion: 'system',
  canvas: DEFAULT_CANVAS,
  defaultZoom: 1,
  boardColor: 'blue',
  sidebarWidth: 240,
  sidebarCollapsed: false,
  boardView: 'grid',
  boardSort: 'updated',
  minimapOpen: true,
  onboarded: false,
  lastBoardId: null,
  lastBackupAt: null,
  backupReminderAfter: null,
};

export async function loadPreferences(): Promise<UserPreferences> {
  const row = await db.preferences.get('user');
  return { ...DEFAULT_PREFERENCES, ...row?.value, canvas: { ...DEFAULT_CANVAS, ...row?.value.canvas } };
}

export const savePreferences = (value: UserPreferences) => db.preferences.put({ key: 'user', value });

const BOOT_KEY = 'cronoboard:boot';

/** Tiny mirror read by `boot.js` before the first paint. Never holds board data. */
export function mirrorBootPreferences(p: UserPreferences, lang: string): void {
  try {
    const { theme, accent, density, motion } = p;
    localStorage.setItem(BOOT_KEY, JSON.stringify({ theme, accent, density, motion, lang }));
  } catch {
    /* Private modes can block localStorage; the only cost is a possible flash. */
  }
}
