import { getLanguage, t } from './i18n';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatRelative(time: number, now = Date.now()): string {
  const diff = now - time;
  if (diff < MINUTE) return t('Just now');
  const rtf = new Intl.RelativeTimeFormat(getLanguage(), { numeric: 'auto', style: 'long' });
  if (diff < HOUR) return rtf.format(-Math.floor(diff / MINUTE), 'minute');
  if (diff < DAY) return rtf.format(-Math.floor(diff / HOUR), 'hour');
  if (diff < 7 * DAY) return rtf.format(-Math.floor(diff / DAY), 'day');
  return new Intl.DateTimeFormat(getLanguage(), {
    day: 'numeric',
    month: 'short',
    ...(new Date(time).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}),
  }).format(time);
}

export const formatDateTime = (time: number) =>
  new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium', timeStyle: 'short' }).format(time);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = -1;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = value < 10 ? 1 : 0;
  return `${new Intl.NumberFormat(getLanguage(), { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

/** Safe file name for downloads on every desktop platform. */
export function fileName(name: string, extension: string): string {
  // eslint-disable-next-line no-control-regex
  const base = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 80);
  return `${base || 'CronoBoard'}.${extension}`;
}
