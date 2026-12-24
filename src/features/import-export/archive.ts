import { CATEGORIES } from '@/features/templates/categories';
import { createId, ID_PATTERN } from '@/lib/id';
import { createBoard, loadBoard, WORKSPACE_ID } from '@/storage/boards';
import { cloneElements } from '@/storage/clone';
import { collectAssetIds, putAsset } from '@/storage/assets';
import { db } from '@/storage/db';
import { ImportError } from '@/storage/errors';
import { hasRoomFor } from '@/storage/quota';
import { migrateDocument, NewerSchemaError, type RawDocument } from '@/storage/schema/migrations';
import { sanitizeBoard, sanitizeCanvas, sanitizeElement, sanitizeFolder } from '@/storage/schema/validate';
import { SCHEMA_VERSION } from '@/types/model';
import type { Asset, Board, BoardElement, Folder, Id, Template } from '@/types/model';
import type { ArchiveRequest, ArchiveResponse } from '@/workers/archive.worker';

/**
 * `.cronoboard` files are ZIP archives:
 *   manifest.json          format, kind, schema version
 *   board.json             (kind "board")      { board, elements }
 *   workspace.json         (kind "workspace")  { name, folders, templates }
 *   boards/<id>.json       (kind "workspace")  one per board
 *   assets.json            name, type and date of every file
 *   assets/<id>            the original bytes
 */
export const ARCHIVE_TYPE = 'application/x-cronoboard';
const FORMAT = 'cronoboard';
export const MAX_ARCHIVE = 1024 * 1024 * 1024;

interface Manifest {
  format: string;
  kind: 'board' | 'workspace';
  schemaVersion: number;
  appVersion: string;
  createdAt: number;
}

type AssetInfo = Pick<Asset, 'id' | 'name' | 'mime' | 'createdAt'>;

function run(request: ArchiveRequest, transfer: Transferable[]): Promise<Extract<ArchiveResponse, { ok: true }>> {
  const worker = new Worker(new URL('../../workers/archive.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Extract<ArchiveResponse, { ok: true }>>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<ArchiveResponse>) => {
      if (data.ok) resolve(data);
      else reject(new ImportError(data.reason === 'too-large' ? 'This file is too large to import.' : 'This file is damaged or is not a CronoBoard file.'));
    };
    worker.onerror = () => reject(new Error('archive-worker-failed'));
    worker.postMessage(request, transfer);
  }).finally(() => worker.terminate());
}

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

/* ───────────── Export ───────────── */

async function pack(kind: Manifest['kind'], json: Record<string, unknown>, assetIds: Set<Id>): Promise<Blob> {
  const manifest: Manifest = { format: FORMAT, kind, schemaVersion: SCHEMA_VERSION, appVersion: __APP_VERSION__, createdAt: Date.now() };
  const files = [{ path: 'manifest.json', data: encode(manifest), compress: true }];
  for (const [path, value] of Object.entries(json)) files.push({ path, data: encode(value), compress: true });
  const info: AssetInfo[] = [];
  for (const id of assetIds) {
    const asset = await db.assets.get(id);
    if (!asset) continue;
    info.push({ id, name: asset.name, mime: asset.mime, createdAt: asset.createdAt });
    files.push({ path: `assets/${id}`, data: new Uint8Array(await asset.blob.arrayBuffer()), compress: asset.mime.startsWith('text/') || asset.mime === 'image/svg+xml' });
  }
  files.push({ path: 'assets.json', data: encode(info), compress: true });
  const { zip } = await run({ kind: 'pack', files }, files.map((f) => f.data.buffer as ArrayBuffer));
  return new Blob([zip as Uint8Array<ArrayBuffer>], { type: ARCHIVE_TYPE });
}

export async function exportBoardFile(id: Id): Promise<Blob> {
  const data = await loadBoard(id);
  if (!data) throw new Error('missing-board');
  return pack('board', { 'board.json': data }, collectAssetIds(data.elements));
}

/** Everything the user created, trash included. */
export async function exportWorkspaceFile(): Promise<Blob> {
  const [workspace, folders, templates, boards] = await Promise.all([db.workspaces.get(WORKSPACE_ID), db.folders.toArray(), db.templates.toArray(), db.boards.toArray()]);
  const json: Record<string, unknown> = { 'workspace.json': { name: workspace?.name ?? '', folders, templates } };
  const assets = new Set<Id>();
  for (const t of templates) collectAssetIds(t.elements, assets);
  for (const { id } of boards) {
    const data = await loadBoard(id);
    if (!data) continue;
    collectAssetIds(data.elements, assets);
    json[`boards/${id}.json`] = data;
  }
  return pack('workspace', json, assets);
}

/* ───────────── Import ───────────── */

export interface ArchiveContent {
  kind: Manifest['kind'];
  createdAt: number;
  boards: { board: Board; elements: BoardElement[] }[];
  folders: Folder[];
  templates: Template[];
  workspaceName: string;
  assets: { info: AssetInfo; data: Uint8Array }[];
  bytes: number;
}

const decode = (data: Uint8Array | undefined): unknown => {
  if (!data) return undefined;
  try {
    return JSON.parse(new TextDecoder().decode(data)) as unknown;
  } catch {
    throw new ImportError('This file is damaged or is not a CronoBoard file.');
  }
};

function readDocument(raw: unknown, version: number): { board: Board; elements: BoardElement[] } | null {
  const doc = raw as RawDocument | undefined;
  if (!doc?.board || !Array.isArray(doc.elements)) return null;
  const upgraded = migrateDocument(doc, version);
  const board = sanitizeBoard(upgraded.board);
  if (!board) return null;
  const elements = upgraded.elements.map((e) => sanitizeElement(e, board.id)).filter((e) => e !== null);
  return { board: { ...board, elementCount: elements.length }, elements };
}

function readTemplate(raw: unknown, version: number): Template | null {
  const r = (raw ?? {}) as Partial<Template>;
  if (typeof r.name !== 'string' || !Array.isArray(r.elements)) return null;
  const id = createId();
  const elements = migrateDocument({ board: {}, elements: r.elements as unknown as RawDocument['elements'] }, version)
    .elements.map((e) => sanitizeElement(e, id))
    .filter((e) => e !== null);
  return {
    id,
    name: r.name.slice(0, 200) || 'Template',
    description: typeof r.description === 'string' ? r.description.slice(0, 300) : '',
    category: CATEGORIES.find((c) => c === r.category) ?? 'Personal',
    canvas: sanitizeCanvas(r.canvas),
    color: sanitizeBoard({ id, color: r.color })!.color,
    elements,
    builtIn: false,
    createdAt: Date.now(),
  };
}

/** Opens and validates an archive without writing anything. */
export async function readArchive(file: Blob): Promise<ArchiveContent> {
  if (file.size > MAX_ARCHIVE) throw new ImportError('This file is too large to import.');
  const data = await file.arrayBuffer();
  const { files = {} } = await run({ kind: 'unpack', data }, [data]);
  const manifest = decode(files['manifest.json']) as Partial<Manifest> | undefined;
  if (manifest?.format !== FORMAT || typeof manifest.schemaVersion !== 'number') throw new ImportError('This file is damaged or is not a CronoBoard file.');
  const version = manifest.schemaVersion;
  try {
    const paths = manifest.kind === 'workspace' ? Object.keys(files).filter((p) => p.startsWith('boards/')) : ['board.json'];
    const boards = paths.map((p) => readDocument(decode(files[p]), version)).filter((b) => b !== null);
    const workspace = (decode(files['workspace.json']) ?? {}) as { name?: unknown; folders?: unknown; templates?: unknown };
    const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
    const infos = list(decode(files['assets.json'])) as Partial<AssetInfo>[];
    const assets = infos.flatMap((info) => {
      const bytes = typeof info.id === 'string' && ID_PATTERN.test(info.id) ? files[`assets/${info.id}`] : undefined;
      if (!bytes) return [];
      const clean: AssetInfo = {
        id: info.id!,
        name: typeof info.name === 'string' ? info.name.slice(0, 255) : 'File',
        mime: typeof info.mime === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(info.mime) ? info.mime : 'application/octet-stream',
        createdAt: typeof info.createdAt === 'number' ? info.createdAt : Date.now(),
      };
      return [{ info: clean, data: bytes }];
    });
    if (!boards.length && manifest.kind !== 'workspace') throw new ImportError('This file does not contain a board.');
    return {
      kind: manifest.kind === 'workspace' ? 'workspace' : 'board',
      createdAt: typeof manifest.createdAt === 'number' ? manifest.createdAt : Date.now(),
      boards,
      folders: list(workspace.folders).map(sanitizeFolder).filter((f) => f !== null),
      templates: list(workspace.templates).map((x) => readTemplate(x, version)).filter((x) => x !== null),
      workspaceName: typeof workspace.name === 'string' ? workspace.name.slice(0, 100) : '',
      assets,
      bytes: assets.reduce((n, a) => n + a.data.byteLength, 0),
    };
  } catch (error) {
    if (error instanceof NewerSchemaError) throw new ImportError('This file was made with a newer version of CronoBoard. Reload the app to update it, then try again.');
    throw error;
  }
}

async function storeAssets(content: ArchiveContent): Promise<Map<Id, Id>> {
  if (!(await hasRoomFor(content.bytes))) throw new ImportError('There is not enough browser storage for this file.');
  const ids = new Map<Id, Id>();
  for (const { info, data } of content.assets) {
    const stored = await putAsset(new Blob([data as Uint8Array<ArrayBuffer>], { type: info.mime }), info.name);
    ids.set(info.id, stored.id);
  }
  return ids;
}

/** Adds the content next to what is already there. Everything gets fresh ids, so nothing is overwritten. */
export async function importArchive(content: ArchiveContent, folderId: Id | null = null): Promise<Board[]> {
  const assetIds = await storeAssets(content);
  const existing = await db.folders.toArray();
  const folders = new Map<Id, Id>();
  let order = Math.max(-1, ...existing.map((f) => f.order));
  for (const f of content.folders) {
    const same = existing.find((e) => e.name.toLowerCase() === f.name.toLowerCase());
    if (same) folders.set(f.id, same.id);
    else {
      const copy = { ...f, id: createId(), workspaceId: WORKSPACE_ID, order: ++order };
      await db.folders.add(copy);
      folders.set(f.id, copy.id);
    }
  }
  if (content.templates.length) {
    await db.templates.bulkAdd(content.templates.map((t) => ({ ...t, elements: cloneElements(t.elements, t.id, assetIds) })));
  }
  const created: Board[] = [];
  for (const { board, elements } of content.boards) {
    const copy = await createBoard({
      name: board.name,
      color: board.color,
      canvas: board.canvas,
      folderId: board.folderId ? (folders.get(board.folderId) ?? folderId) : folderId,
      elements: elements.map((el) => (el.type === 'image' || el.type === 'file' ? { ...el, assetId: assetIds.get(el.assetId) ?? el.assetId } : el)),
    });
    const extra = { favorite: board.favorite, trashedAt: content.kind === 'workspace' ? board.trashedAt : null, viewport: board.viewport, createdAt: board.createdAt, updatedAt: content.kind === 'workspace' ? board.updatedAt : Date.now() };
    await db.boards.update(copy.id, extra);
    created.push({ ...copy, ...extra });
  }
  return created;
}

/** Swaps the whole workspace for the one in a backup. Files are stored first: a failure leaves everything as it was. */
export async function restoreWorkspace(content: ArchiveContent): Promise<Board[]> {
  const before = { boards: await db.boards.toCollection().primaryKeys(), folders: await db.folders.toCollection().primaryKeys(), templates: await db.templates.toCollection().primaryKeys() };
  const created = await importArchive(content);
  await db.transaction('rw', db.tables, async () => {
    await db.elements.where('boardId').anyOf(before.boards).delete();
    await db.snapshots.where('boardId').anyOf(before.boards).delete();
    await db.thumbnails.bulkDelete(before.boards);
    await db.boards.bulkDelete(before.boards);
    await db.templates.bulkDelete(before.templates);
    // Folders that the backup also has were reused, so only the others go.
    const names = new Set(content.folders.map((f) => f.name.toLowerCase()));
    await db.folders.where('id').anyOf(before.folders).filter((f) => !names.has(f.name.toLowerCase())).delete();
    if (content.workspaceName) await db.workspaces.update(WORKSPACE_ID, { name: content.workspaceName });
  });
  return created;
}
