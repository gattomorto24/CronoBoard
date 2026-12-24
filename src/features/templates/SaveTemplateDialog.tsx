import { useState } from 'react';
import { BoardPicture } from '@/components/BoardPicture';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/controls';
import { Dialog, DialogFooter } from '@/components/ui/Dialog';
import { reportError } from '@/features/boards/boardActions';
import { createId } from '@/lib/id';
import { t } from '@/lib/i18n';
import { db } from '@/storage/db';
import { useEditor } from '@/stores/editor';
import { toast } from '@/stores/ui';
import type { TemplateCategory } from '@/types/model';
import { CATEGORIES } from './categories';

export function SaveTemplateDialog({ onClose }: { onClose: () => void }) {
  const board = useEditor((s) => s.board);
  // The dialog describes the board as it was when it opened.
  const [elements] = useState(() => Object.values(useEditor.getState().elements));
  const [category, setCategory] = useState<TemplateCategory>('Personal');
  if (!board) return null;

  const save = async (form: FormData) => {
    const name = String(form.get('name') ?? '').trim();
    if (!name) return;
    try {
      await db.templates.add({
        id: createId(),
        name,
        description: String(form.get('description') ?? '').trim(),
        category,
        canvas: board.canvas,
        color: board.color,
        elements,
        builtIn: false,
        createdAt: Date.now(),
      });
      onClose();
      toast('success', t('“{name}” added to your templates.', { name }));
    } catch (error) {
      reportError(error, t('The template could not be saved.'));
    }
  };

  return (
    <Dialog open onClose={onClose} title={t('Save as template')} description={t('Start new boards from this layout. Later changes to this board do not affect the template.')} width={460}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(new FormData(e.currentTarget));
        }}
      >
        <div className="flex flex-col gap-3.5 px-5">
          <BoardPicture elements={elements} className="w-full rounded-card border border-line" />
          <label className="block">
            <span className="mb-1.5 block text-label text-ink-2">{t('Name')}</span>
            <input name="name" className="field" defaultValue={board.name} maxLength={200} required autoFocus autoComplete="off" onFocus={(e) => e.currentTarget.select()} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-label text-ink-2">{t('Description')}</span>
            <input name="description" className="field" maxLength={300} placeholder={t('Optional')} autoComplete="off" />
          </label>
          <div>
            <span className="mb-1.5 block text-label text-ink-2">{t('Category')}</span>
            <Select label={t('Category')} value={category} options={CATEGORIES.map((c) => ({ value: c, label: t(c) }))} onChange={setCategory} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button variant="primary" type="submit" disabled={!elements.length}>
            {t('Save template')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
