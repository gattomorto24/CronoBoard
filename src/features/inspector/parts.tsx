import type { ReactNode } from 'react';
import { Switch } from '@/components/ui/controls';

export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="flex flex-col gap-2 border-t border-[var(--material-line)] px-3.5 py-3 first:border-t-0">
    <header className="flex h-5 items-center justify-between">
      <h3 className="text-label font-semibold">{title}</h3>
      {action}
    </header>
    {children}
  </section>
);

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2">
    <span className="truncate text-label text-ink-2">{label}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

export const Pair = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-2">{children}</div>;

export const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex min-h-7 items-center justify-between gap-3 text-label text-ink-2">
    {label}
    <Switch label={label} checked={checked} onChange={onChange} />
  </label>
);
