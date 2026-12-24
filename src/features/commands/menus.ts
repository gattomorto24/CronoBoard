import type { MenuEntry } from '@/components/ui/Menu';
import { t } from '@/lib/i18n';
import { selectedElements, useEditor } from '@/stores/editor';
import { openDialog } from '@/stores/ui';
import { AlignStartVertical, Crop, ImageDown, PencilLine } from 'lucide-react';
import { openSelected } from './actions';
import { pasteFromMenu, pointer } from './clipboard';
import { command, isEnabled } from './registry';

export const entry = (id: string, over: { run?: () => void } = {}): MenuEntry => {
  const c = command(id);
  return {
    label: t(c.title),
    icon: c.icon,
    shortcut: c.shortcut,
    danger: id === 'edit.delete',
    disabled: !isEnabled(c),
    onSelect: over.run ?? c.run,
  };
};

const line: MenuEntry = { type: 'separator' };

/** Right-click menu for whatever is selected at the moment it opens. */
export function contextMenu(): MenuEntry[] {
  const items = selectedElements();
  const at = pointer.at;
  const paste = entry('edit.paste', { run: () => void pasteFromMenu(at) });
  if (!items.length) {
    return [
      paste,
      entry('edit.selectAll'),
      line,
      entry('view.fit'),
      entry('view.reset'),
      line,
      entry('board.export'),
      entry('board.versions'),
    ];
  }
  const only = items.length === 1 ? items[0]! : null;
  const locked = items.every((el) => el.locked);
  const editable = only && !only.locked && !['drawing', 'file'].includes(only.type);
  return [
    ...(editable
      ? [
          {
            label: only.type === 'image' ? t('Crop') : t('Edit'),
            icon: only.type === 'image' ? Crop : PencilLine,
            shortcut: 'Enter',
            // The menu returns focus when it closes; start editing after that.
            onSelect: () => setTimeout(openSelected, 0),
          } satisfies MenuEntry,
          line,
        ]
      : []),
    entry('edit.cut'),
    entry('edit.copy'),
    paste,
    entry('edit.duplicate'),
    line,
    ...(items.length > 1 ? [entry('arrange.group')] : []),
    ...(items.some((el) => el.groupId) ? [entry('arrange.ungroup')] : []),
    entry(locked ? 'arrange.unlock' : 'arrange.lock'),
    line,
    entry('arrange.front'),
    entry('arrange.forward'),
    entry('arrange.backward'),
    entry('arrange.back'),
    ...(items.length > 1
      ? [
          {
            type: 'sub',
            label: t('Align'),
            icon: AlignStartVertical,
            items: [
              ...['align.left', 'align.center', 'align.right'].map((id) => entry(id)),
              line,
              ...['align.top', 'align.middle', 'align.bottom'].map((id) => entry(id)),
              line,
              ...['distribute.x', 'distribute.y'].map((id) => entry(id)),
            ],
          } satisfies MenuEntry,
        ]
      : []),
    line,
    { label: t('Export selection'), icon: ImageDown, onSelect: () => openDialog({ kind: 'export', scope: 'selection' }) },
    line,
    entry('edit.delete'),
  ];
}

export const boardIsEmpty = () => useEditor.getState().order.length === 0;
