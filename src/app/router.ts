import { useSyncExternalStore } from 'react';
import type { Id } from '@/types/model';

/**
 * Hash routes: a static host such as GitHub Pages serves one file, and every
 * address still survives a refresh or a bookmark.
 */
export type Route =
  | { page: 'home' | 'all' | 'recent' | 'favorites' | 'templates' | 'trash' | 'transfer' | 'new' }
  | { page: 'folder'; id: Id }
  | { page: 'board'; id: Id; focus?: Id };

const SIMPLE = ['all', 'recent', 'favorites', 'templates', 'trash', 'transfer', 'new'] as const;

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [head = '', id = ''] = path.split('/').map(decodeURIComponent);
  if (head === 'board' && id) {
    const focus = new URLSearchParams(query).get('focus');
    return { page: 'board', id, ...(focus ? { focus } : {}) };
  }
  if (head === 'folder' && id) return { page: 'folder', id };
  const simple = SIMPLE.find((s) => s === head);
  return { page: simple ?? 'home' };
}

export function routeHash(route: Route): string {
  switch (route.page) {
    case 'home':
      return '#/';
    case 'board':
      return `#/board/${route.id}${route.focus ? `?focus=${route.focus}` : ''}`;
    case 'folder':
      return `#/folder/${route.id}`;
    default:
      return `#/${route.page}`;
  }
}

let current = parseRoute(globalThis.location?.hash ?? '');
let currentHash = globalThis.location?.hash ?? '';
const listeners = new Set<() => void>();

globalThis.window?.addEventListener('hashchange', () => {
  if (location.hash === currentHash) return;
  currentHash = location.hash;
  current = parseRoute(currentHash);
  listeners.forEach((l) => l());
});

export function navigate(route: Route, { replace = false } = {}): void {
  const hash = routeHash(route);
  if (hash === location.hash) return;
  if (replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = hash;
}

export const useRoute = (): Route =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
