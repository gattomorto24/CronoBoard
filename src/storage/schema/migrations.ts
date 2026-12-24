import { SCHEMA_VERSION } from '@/types/model';

/** A board and its elements as loosely typed JSON, before validation. */
export interface RawDocument {
  board: Record<string, unknown>;
  elements: Record<string, unknown>[];
}

type Migration = (doc: RawDocument) => RawDocument;

/**
 * `migrations[n]` upgrades a document from version `n` to `n + 1`.
 * They run on stored boards, imported files and snapshots alike. Never edit a
 * published migration: add a new one and bump `SCHEMA_VERSION`.
 */
export const migrations: Record<number, Migration> = {};

export class NewerSchemaError extends Error {
  override name = 'NewerSchemaError';
}

export function migrateDocument(
  doc: RawDocument,
  from: number,
  { target = SCHEMA_VERSION, steps = migrations }: { target?: number; steps?: Record<number, Migration> } = {},
): RawDocument {
  if (from > target) throw new NewerSchemaError(`Document uses schema ${from}, this app supports up to ${target}`);
  let current = doc;
  for (let v = from; v < target; v++) {
    const step = steps[v];
    if (!step) throw new Error(`Missing migration from schema ${v}`);
    current = step(current);
  }
  return current;
}
