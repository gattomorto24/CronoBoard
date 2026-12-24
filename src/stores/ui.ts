import { create } from 'zustand';
import { createId } from '@/lib/id';
import type { Id } from '@/types/model';

export type SettingsSection = 'general' | 'appearance' | 'canvas' | 'storage' | 'privacy' | 'about';

export type AppDialog =
  | { kind: 'settings'; section?: SettingsSection }
  | { kind: 'shortcuts' }
  | { kind: 'export'; scope?: 'board' | 'selection' | 'viewport' }
  | { kind: 'versions' }
  | { kind: 'save-template' }
  | { kind: 'pdf'; elementId: Id };

export interface Confirmation {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  resolve: (confirmed: boolean) => void;
}

export interface Prompt {
  title: string;
  label: string;
  value: string;
  confirmLabel: string;
  resolve: (value: string | null) => void;
}

export interface Toast {
  id: Id;
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
  action?: { label: string; run: () => void };
  duration: number;
}

interface UiState {
  dialog: AppDialog | null;
  paletteOpen: boolean;
  confirmation: Confirmation | null;
  prompt: Prompt | null;
  toasts: Toast[];
  sidebarDrawer: boolean;
  inspectorOpen: boolean;
  findOpen: boolean;
  online: boolean;
}

export const useUi = create<UiState>(() => ({
  dialog: null,
  paletteOpen: false,
  confirmation: null,
  prompt: null,
  toasts: [],
  sidebarDrawer: false,
  inspectorOpen: false,
  findOpen: false,
  online: globalThis.navigator?.onLine ?? true,
}));

export const openDialog = (dialog: AppDialog) => useUi.setState({ dialog, paletteOpen: false });
export const closeDialog = () => useUi.setState({ dialog: null });

export const confirm = (options: Omit<Confirmation, 'resolve'>): Promise<boolean> =>
  new Promise((resolve) => useUi.setState({ confirmation: { ...options, resolve } }));

export const askText = (options: Omit<Prompt, 'resolve'>): Promise<string | null> =>
  new Promise((resolve) => useUi.setState({ prompt: { ...options, resolve } }));

const DURATIONS: Record<Toast['tone'], number> = { success: 3200, info: 4200, warning: 7000, error: 9000 };

export function toast(tone: Toast['tone'], message: string, extra: Partial<Pick<Toast, 'action' | 'duration' | 'id'>> = {}): Id {
  const id = extra.id ?? createId();
  const entry: Toast = { tone, message, duration: DURATIONS[tone], ...extra, id };
  useUi.setState((s) => ({ toasts: [...s.toasts.filter((x) => x.id !== id), entry].slice(-4) }));
  return id;
}

export const dismissToast = (id: Id) => useUi.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));

if (typeof window !== 'undefined') {
  const sync = () => useUi.setState({ online: navigator.onLine });
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
}
