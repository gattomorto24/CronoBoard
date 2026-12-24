import { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogFooter } from '@/components/ui/Dialog';
import { t } from '@/lib/i18n';
import { useUi } from '@/stores/ui';

/** Hosts for `confirm()` and `askText()`. Content is kept while the dialog animates out. */
export function ConfirmHost() {
  const active = useUi((s) => s.confirmation);
  const last = useRef(active);
  if (active) last.current = active;
  const c = last.current;
  if (!c) return null;
  const answer = (value: boolean) => {
    active?.resolve(value);
    useUi.setState({ confirmation: null });
  };
  return (
    <Dialog open={!!active} onClose={() => answer(false)} title={c.title} description={c.message} width={420} sheet={false}>
      <DialogFooter>
        {/* Enter must never confirm something that cannot be undone. */}
        <Button onClick={() => answer(false)} autoFocus={c.danger}>
          {t('Cancel')}
        </Button>
        <Button variant={c.danger ? 'danger' : 'primary'} onClick={() => answer(true)} autoFocus={!c.danger}>
          {c.confirmLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export function PromptHost() {
  const active = useUi((s) => s.prompt);
  const last = useRef(active);
  if (active) last.current = active;
  const p = last.current;
  if (!p) return null;
  const answer = (value: string | null) => {
    active?.resolve(value);
    useUi.setState({ prompt: null });
  };
  return (
    <Dialog open={!!active} onClose={() => answer(null)} title={p.title} width={400} sheet={false}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get('value') ?? '').trim();
          if (value) answer(value);
        }}
      >
        <label className="block px-5">
          <span className="mb-1.5 block text-label text-ink-2">{p.label}</span>
          <input name="value" className="field" defaultValue={p.value} maxLength={200} autoFocus autoComplete="off" onFocus={(e) => e.currentTarget.select()} />
        </label>
        <DialogFooter>
          <Button onClick={() => answer(null)}>{t('Cancel')}</Button>
          <Button variant="primary" type="submit">
            {p.confirmLabel}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
