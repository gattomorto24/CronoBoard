/** True when a write failed because the browser refused more space. */
export function isQuotaError(error: unknown): boolean {
  let e: unknown = error;
  for (let i = 0; e && i < 5; i++) {
    const name = (e as { name?: string }).name;
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
    e = (e as { inner?: unknown }).inner;
  }
  return false;
}

/** Raised for files we refuse to import. `message` is an i18n key shown to the user. */
export class ImportError extends Error {
  override name = 'ImportError';
}
