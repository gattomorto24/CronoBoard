import { createId } from '@/lib/id';
import type { Asset, BoardElement, Id } from '@/types/model';
import { db } from './db';

async function sha256(blob: Blob): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Stores a file locally. The same content is only ever kept once. */
export async function putAsset(blob: Blob, name: string): Promise<Asset> {
  const hash = await sha256(blob);
  if (hash) {
    const existing = await db.assets.where('hash').equals(hash).first();
    if (existing) return existing;
  }
  const asset: Asset = {
    id: createId(),
    name,
    mime: blob.type || 'application/octet-stream',
    size: blob.size,
    hash,
    // A plain Blob: some browsers drop File handles once the original changes on disk.
    blob: new Blob([await blob.arrayBuffer()], { type: blob.type }),
    createdAt: Date.now(),
  };
  await db.assets.add(asset);
  return asset;
}

const urls = new Map<Id, string>();

/** Object URL for an asset, created once and shared until `releaseAssetUrls`. */
export async function assetUrl(id: Id): Promise<string | null> {
  const known = urls.get(id);
  if (known) return known;
  const asset = await db.assets.get(id);
  if (!asset) return null;
  const again = urls.get(id);
  if (again) return again;
  const url = URL.createObjectURL(asset.blob);
  urls.set(id, url);
  return url;
}

export const cachedAssetUrl = (id: Id) => urls.get(id) ?? null;

export function releaseAssetUrls(): void {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
}

export function collectAssetIds(elements: Iterable<BoardElement>, into = new Set<Id>()): Set<Id> {
  for (const el of elements) if (el.type === 'image' || el.type === 'file') into.add(el.assetId);
  return into;
}

/** Assets nothing points to: not a board, a trashed board, a version, or a saved template. */
export async function findUnusedAssets(): Promise<{ ids: Id[]; bytes: number }> {
  const used = new Set<Id>();
  await db.elements.where('type').anyOf('image', 'file').each((el) => void collectAssetIds([el], used));
  await db.snapshots.each((s) => void collectAssetIds(s.elements, used));
  await db.templates.each((t) => void collectAssetIds(t.elements, used));
  const ids: Id[] = [];
  let bytes = 0;
  await db.assets.each((a) => {
    if (used.has(a.id)) return;
    ids.push(a.id);
    bytes += a.size;
  });
  return { ids, bytes };
}

export const deleteAssets = (ids: Id[]) => db.assets.bulkDelete(ids);
