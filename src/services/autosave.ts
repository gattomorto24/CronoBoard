import { saveBoardChanges, type BoardChanges } from '@/storage/boards';
import { isQuotaError } from '@/storage/errors';
import { clearJournal, writeJournal } from '@/storage/journal';
import type { Board, BoardElement, Id } from '@/types/model';

export type SaveStatus = 'saved' | 'saving' | 'error';
export type SaveError = 'quota' | 'unknown';

const DEBOUNCE = 400;
const MAX_WAIT = 2500;
const RETRY = 6000;

/**
 * Collects element-level changes and writes them in batches. The status it reports is
 * `saved` only after IndexedDB confirmed the transaction and nothing newer is pending.
 */
export class Autosaver {
  private upserts = new Map<Id, BoardElement>();
  private removals = new Set<Id>();
  private board: Partial<Board> = {};
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstQueuedAt = 0;
  private running: Promise<void> | null = null;

  constructor(
    readonly boardId: Id,
    private readonly report: (status: SaveStatus, error?: SaveError) => void,
    private readonly write: typeof saveBoardChanges = saveBoardChanges,
  ) {}

  get pending(): boolean {
    return this.upserts.size > 0 || this.removals.size > 0 || Object.keys(this.board).length > 0;
  }

  queueElements(upserts: Iterable<BoardElement>, removals: Iterable<Id>): void {
    for (const el of upserts) {
      this.upserts.set(el.id, el);
      this.removals.delete(el.id);
    }
    for (const id of removals) {
      this.upserts.delete(id);
      this.removals.add(id);
    }
    this.report('saving');
    this.schedule();
  }

  /** `quiet` is for bookkeeping such as the camera position, which the user did not "edit". */
  queueBoard(patch: Partial<Board>, quiet = false): void {
    Object.assign(this.board, patch);
    if (!quiet) this.report('saving');
    this.schedule();
  }

  private schedule(delay = DEBOUNCE): void {
    const now = performance.now();
    if (!this.timer) this.firstQueuedAt = now;
    clearTimeout(this.timer);
    const wait = Math.max(0, Math.min(delay, this.firstQueuedAt + MAX_WAIT - now));
    this.timer = setTimeout(() => void this.flush(), delay === RETRY ? RETRY : wait);
  }

  private take(): BoardChanges {
    const changes = { upserts: [...this.upserts.values()], removals: [...this.removals], board: this.board };
    this.upserts = new Map();
    this.removals = new Set();
    this.board = {};
    return changes;
  }

  /** Puts failed changes back without overwriting anything newer. */
  private restore(changes: BoardChanges): void {
    for (const el of changes.upserts) if (!this.upserts.has(el.id) && !this.removals.has(el.id)) this.upserts.set(el.id, el);
    for (const id of changes.removals) if (!this.upserts.has(id)) this.removals.add(id);
    this.board = { ...changes.board, ...this.board };
  }

  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    // One transaction at a time keeps writes in order.
    if (this.running) await this.running;
    if (!this.pending) return;
    const changes = this.take();
    this.running = this.write(this.boardId, changes).then(
      () => {
        if (this.pending) return;
        clearJournal(this.boardId);
        this.report('saved');
      },
      (error: unknown) => {
        console.error('Autosave failed', error);
        this.restore(changes);
        this.report('error', isQuotaError(error) ? 'quota' : 'unknown');
        this.schedule(RETRY);
      },
    );
    await this.running;
    this.running = null;
  }

  /** Called while the page is going away: keeps a copy in case the write is cut short. */
  emergencyFlush(): void {
    if (this.pending) {
      const changes: BoardChanges = { upserts: [...this.upserts.values()], removals: [...this.removals], board: {} };
      if (changes.upserts.length || changes.removals.length) writeJournal(this.boardId, changes);
    }
    void this.flush();
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
