import 'fake-indexeddb/auto';

/** Node has no Web Storage without a flag; the app only needs the basics. */
class MemoryStorage implements Storage {
  [name: string]: unknown;
  constructor() {
    Object.defineProperty(this, 'length', { get: () => Object.keys(this).length });
  }
  declare readonly length: number;
  key(index: number): string | null {
    return Object.keys(this)[index] ?? null;
  }
  getItem(key: string): string | null {
    return Object.hasOwn(this, key) ? String(this[key]) : null;
  }
  setItem(key: string, value: string): void {
    this[key] = value;
  }
  removeItem(key: string): void {
    delete this[key];
  }
  clear(): void {
    for (const key of Object.keys(this)) delete this[key];
  }
}

Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });

/** Runs the archive worker's real code on the main thread. */
class InlineWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  postMessage(data: unknown): void {
    const scope = globalThis as unknown as { self: unknown; postMessage: (m: unknown) => void; onmessage: ((e: { data: unknown }) => void) | null };
    scope.self = globalThis;
    void import('@/workers/archive.worker').then(() => {
      scope.postMessage = (message) => this.onmessage?.({ data: message });
      scope.onmessage?.({ data });
    });
  }
  terminate(): void {
    this.onmessage = null;
  }
}

Object.defineProperty(globalThis, 'Worker', { value: InlineWorker, configurable: true });
