import { create } from 'zustand';
import {
  applyPatch,
  diff,
  pushEntry,
  sealHistory,
  sortIds,
  type ElementMap,
  type HistoryEntry,
  type Patch,
} from '@/features/canvas/logic/history';
import type { ElementLookup } from '@/features/connectors/route';
import { Autosaver, type SaveError, type SaveStatus } from '@/services/autosave';
import type { Board, BoardElement, Id } from '@/types/model';

interface EditorState {
  board: Board | null;
  elements: ElementMap;
  /** Back to front. */
  order: Id[];
  selection: Id[];
  editingId: Id | null;
  croppingId: Id | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  saveStatus: SaveStatus;
  saveError: SaveError | null;
  /** Element count at the last automatic version, to know whether a new one is worth keeping. */
  revision: number;
}

const EMPTY: EditorState = {
  board: null,
  elements: {},
  order: [],
  selection: [],
  editingId: null,
  croppingId: null,
  past: [],
  future: [],
  saveStatus: 'saved',
  saveError: null,
  revision: 0,
};

export const useEditor = create<EditorState>(() => EMPTY);

let saver: Autosaver | null = null;

export const lookup: ElementLookup = (id) => useEditor.getState().elements[id];
export const autosaver = () => saver;

export function openEditor(board: Board, elements: BoardElement[]): void {
  saver?.dispose();
  const map: ElementMap = Object.fromEntries(elements.map((el) => [el.id, el]));
  saver = new Autosaver(board.id, (saveStatus, saveError) =>
    useEditor.setState({ saveStatus, saveError: saveError ?? null }),
  );
  useEditor.setState({ ...EMPTY, board, elements: map, order: sortIds(map) });
}

/** Replaces the content with what another tab saved. */
export function reloadElements(elements: BoardElement[], board: Board): void {
  const map: ElementMap = Object.fromEntries(elements.map((el) => [el.id, el]));
  useEditor.setState((s) => ({
    board,
    elements: map,
    order: sortIds(map),
    selection: s.selection.filter((id) => map[id]),
    past: [],
    future: [],
  }));
}

export async function closeEditor(): Promise<void> {
  const closing = saver;
  await closing?.flush();
  if (saver === closing) {
    saver?.dispose();
    saver = null;
    useEditor.setState(EMPTY);
  }
}

export interface ChangeOptions {
  remove?: Iterable<Id>;
  /** Same key in a row = one undo step (typing, dragging a slider). */
  mergeKey?: string;
  /** Skip history for bookkeeping such as measured heights. */
  silent?: boolean;
  select?: Id[];
}

function commit(patch: Patch, extra: Partial<EditorState>): void {
  const state = useEditor.getState();
  const elements = applyPatch(state.elements, patch);
  const reordered = [...patch].some(([id, el]) => !el || el.z !== state.elements[id]?.z);
  useEditor.setState({
    elements,
    ...(reordered ? { order: sortIds(elements) } : {}),
    revision: state.revision + 1,
    ...extra,
  });
  const upserts: BoardElement[] = [];
  const removals: Id[] = [];
  for (const [id, el] of patch) {
    if (el) upserts.push(el);
    else removals.push(id);
  }
  const updatedAt = Date.now();
  const elementCount = Object.keys(elements).length;
  saver?.queueElements(upserts, removals);
  saver?.queueBoard({ updatedAt, elementCount });
}

/** The single entry point for modifying a board. */
export function change(upserts: BoardElement[], options: ChangeOptions = {}): void {
  const state = useEditor.getState();
  const now = Date.now();
  const stamped = upserts.map((el) => (state.elements[el.id] === el ? el : { ...el, updatedAt: now }));
  const step = diff(state.elements, stamped, options.remove ?? []);
  if (!step) {
    if (options.select) select(options.select);
    return;
  }
  const extra: Partial<EditorState> = {};
  if (!options.silent) {
    extra.past = pushEntry(state.past, { ...step, mergeKey: options.mergeKey ?? null });
    extra.future = [];
  }
  const gone = [...step.after].filter(([, el]) => !el).map(([id]) => id);
  if (gone.length) {
    extra.selection = state.selection.filter((id) => !gone.includes(id));
    if (state.editingId && gone.includes(state.editingId)) extra.editingId = null;
  }
  if (options.select) extra.selection = options.select;
  commit(step.after, extra);
}

/** Applies `patch` to every listed element, ignoring ids that no longer exist. */
export function update<T extends BoardElement = BoardElement>(
  ids: Id | Id[],
  patch: Partial<T> | ((el: T) => T),
  options?: ChangeOptions,
): void {
  const { elements } = useEditor.getState();
  const next = (Array.isArray(ids) ? ids : [ids]).flatMap((id) => {
    const el = elements[id] as T | undefined;
    if (!el) return [];
    return [typeof patch === 'function' ? patch(el) : ({ ...el, ...patch } as T)];
  });
  change(next, options);
}

function travel(direction: 'undo' | 'redo'): void {
  const { past, future, editingId } = useEditor.getState();
  if (editingId) useEditor.setState({ editingId: null });
  const entry = direction === 'undo' ? past.at(-1) : future.at(-1);
  if (!entry) return;
  const now = Date.now();
  const source = direction === 'undo' ? entry.before : entry.after;
  // Fresh timestamps so crash recovery treats an undo as the newest change.
  const patch: Patch = new Map([...source].map(([id, el]) => [id, el && { ...el, updatedAt: now }]));
  const present = [...patch].filter(([, el]) => el).map(([id]) => id);
  commit(patch, {
    past: direction === 'undo' ? past.slice(0, -1) : [...past, { ...entry, mergeKey: null }],
    future: direction === 'undo' ? [...future, entry] : future.slice(0, -1),
    selection: present,
    croppingId: null,
  });
}

export const undo = () => travel('undo');
export const redo = () => travel('redo');
export const seal = () => useEditor.setState((s) => ({ past: sealHistory(s.past) }));

export function select(ids: Id[]): void {
  const { selection, croppingId } = useEditor.getState();
  if (ids.length === selection.length && ids.every((id, i) => id === selection[i])) return;
  useEditor.setState({ selection: ids, ...(croppingId && !ids.includes(croppingId) ? { croppingId: null } : {}) });
}

export function startEditing(id: Id): void {
  const el = useEditor.getState().elements[id];
  if (!el || el.locked) return;
  useEditor.setState({ editingId: id, selection: [id], croppingId: null });
}

export function stopEditing(): void {
  if (!useEditor.getState().editingId) return;
  useEditor.setState((s) => ({ editingId: null, past: sealHistory(s.past) }));
}

/** Changes to the board itself (name, grid, folder). Not part of undo. */
export function patchBoard(patch: Partial<Board>, quiet = false): void {
  const { board } = useEditor.getState();
  if (!board) return;
  const full = quiet ? patch : { ...patch, updatedAt: Date.now() };
  useEditor.setState({ board: { ...board, ...full } });
  saver?.queueBoard(full, quiet);
}

/** Selected ids plus everything grouped with them. */
export function withGroups(ids: Id[]): Id[] {
  const { elements, order } = useEditor.getState();
  const groups = new Set(ids.map((id) => elements[id]?.groupId).filter(Boolean));
  if (!groups.size) return ids;
  const set = new Set(ids);
  return order.filter((id) => set.has(id) || groups.has(elements[id]!.groupId));
}

export const selectedElements = (): BoardElement[] => {
  const { selection, elements } = useEditor.getState();
  return selection.flatMap((id) => elements[id] ?? []);
};

export const nextZ = () => {
  const { elements, order } = useEditor.getState();
  const top = order.at(-1);
  return (top ? elements[top]!.z : 0) + 1;
};
