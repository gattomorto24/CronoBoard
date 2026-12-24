import type { BoardElement, Id } from '@/types/model';

/** `null` means "does not exist". Elements are immutable, so entries only hold references. */
export type Patch = Map<Id, BoardElement | null>;

export interface HistoryEntry {
  before: Patch;
  after: Patch;
  /** Consecutive changes with the same key collapse into one step. */
  mergeKey: string | null;
}

export type ElementMap = Record<Id, BoardElement>;

const LIMIT = 200;

export function diff(elements: ElementMap, upserts: BoardElement[], removals: Iterable<Id>): Omit<HistoryEntry, 'mergeKey'> | null {
  const before: Patch = new Map();
  const after: Patch = new Map();
  for (const el of upserts) {
    if (elements[el.id] === el) continue;
    before.set(el.id, elements[el.id] ?? null);
    after.set(el.id, el);
  }
  for (const id of removals) {
    if (!elements[id]) continue;
    before.set(id, elements[id]);
    after.set(id, null);
  }
  return before.size ? { before, after } : null;
}

export function applyPatch(elements: ElementMap, patch: Patch): ElementMap {
  const next = { ...elements };
  for (const [id, el] of patch) {
    if (el) next[id] = el;
    else delete next[id];
  }
  return next;
}

export function pushEntry(past: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const last = past.at(-1);
  if (last && entry.mergeKey && last.mergeKey === entry.mergeKey) {
    const before: Patch = new Map(last.before);
    for (const [id, el] of entry.before) if (!before.has(id)) before.set(id, el);
    return [...past.slice(0, -1), { before, after: new Map([...last.after, ...entry.after]), mergeKey: entry.mergeKey }];
  }
  return [...past.slice(-(LIMIT - 1)), entry];
}

/** Stops the latest entry from absorbing further changes. */
export function sealHistory(past: HistoryEntry[]): HistoryEntry[] {
  const last = past.at(-1);
  return last?.mergeKey ? [...past.slice(0, -1), { ...last, mergeKey: null }] : past;
}

export const sortIds = (elements: ElementMap): Id[] =>
  Object.values(elements)
    .sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1))
    .map((el) => el.id);
