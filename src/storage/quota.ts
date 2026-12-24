export interface StorageUsage {
  used: number;
  quota: number;
  persisted: boolean;
}

export async function storageUsage(): Promise<StorageUsage | null> {
  if (!navigator.storage?.estimate) return null;
  const [{ usage = 0, quota = 0 }, persisted] = await Promise.all([
    navigator.storage.estimate(),
    navigator.storage.persisted?.() ?? Promise.resolve(false),
  ]);
  return { used: usage, quota, persisted };
}

/** Whether `bytes` more would leave the browser dangerously close to its limit. */
export async function hasRoomFor(bytes: number): Promise<boolean> {
  const usage = await storageUsage();
  if (!usage?.quota) return true;
  return usage.used + bytes * 1.1 < usage.quota * 0.98;
}

export const requestPersistence = async (): Promise<boolean> => (await navigator.storage?.persist?.()) ?? false;
