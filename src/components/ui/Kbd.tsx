import { shortcutKeys, IS_APPLE } from '@/lib/platform';

export function Kbd({ keys, boxed = false }: { keys: string; boxed?: boolean }) {
  const parts = shortcutKeys(keys);
  return (
    <span className={boxed ? 'kbd-boxed flex gap-1' : 'kbd'} aria-hidden={!boxed}>
      {boxed ? parts.map((k, i) => <kbd key={i}>{k}</kbd>) : <span>{parts.join(IS_APPLE ? '' : '+')}</span>}
    </span>
  );
}
