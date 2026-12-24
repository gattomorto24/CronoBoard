import { createId } from '@/lib/id';
import type { Folder, FolderIcon, Id, Workspace } from '@/types/model';
import { WORKSPACE_ID } from './boards';
import { db } from './db';

const SEED: { name: string; icon: FolderIcon }[] = [
  { name: 'Personal', icon: 'user' },
  { name: 'School', icon: 'school' },
  { name: 'Work', icon: 'briefcase' },
  { name: 'Projects', icon: 'layers' },
];

/** Creates the workspace and its starting folders the first time the app runs. */
export async function ensureWorkspace(translate: (s: string) => string): Promise<boolean> {
  return db.transaction('rw', db.workspaces, db.folders, async () => {
    if (await db.workspaces.get(WORKSPACE_ID)) return false;
    const now = Date.now();
    await db.workspaces.add({ id: WORKSPACE_ID, name: translate('My workspace'), createdAt: now });
    await db.folders.bulkAdd(
      SEED.map((f, i) => ({ ...f, name: translate(f.name), id: createId(), workspaceId: WORKSPACE_ID, order: i, createdAt: now })),
    );
    return true;
  });
}

export const renameWorkspace = (name: string) => db.workspaces.update(WORKSPACE_ID, { name } satisfies Partial<Workspace>);

export async function createFolder(name: string): Promise<Folder> {
  const last = await db.folders.orderBy('order').last();
  const folder: Folder = {
    id: createId(),
    workspaceId: WORKSPACE_ID,
    name,
    icon: 'folder',
    order: (last?.order ?? -1) + 1,
    createdAt: Date.now(),
  };
  await db.folders.add(folder);
  return folder;
}

export const renameFolder = (id: Id, name: string) => db.folders.update(id, { name });

/** Boards survive: they simply leave the folder. */
export async function deleteFolder(id: Id): Promise<void> {
  await db.transaction('rw', db.folders, db.boards, async () => {
    await db.boards.where('folderId').equals(id).modify({ folderId: null });
    await db.folders.delete(id);
  });
}

export async function reorderFolders(ids: Id[]): Promise<void> {
  await db.transaction('rw', db.folders, async () => {
    await Promise.all(ids.map((id, order) => db.folders.update(id, { order })));
  });
}
