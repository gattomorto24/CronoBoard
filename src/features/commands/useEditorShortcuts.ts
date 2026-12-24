import { useEffect } from 'react';
import { isTypingTarget } from '@/lib/platform';
import { select, stopEditing, useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { setTool, useTools } from '@/stores/tools';
import { useUi } from '@/stores/ui';
import { cycleSelection, nudge, openSelected } from './actions';
import { copySelection, cutSelection, pasteEvent } from './clipboard';
import { COMMANDS, isEnabled } from './registry';

/** Normalises an event to the notation used by commands, e.g. `Mod+Shift+Z`. */
function signature(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Mod');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');
  let key = e.key;
  // Bracket keys move around between layouts; their physical position does not.
  if (e.code === 'BracketLeft' || key === '[' || key === '{') key = '[';
  else if (e.code === 'BracketRight' || key === ']' || key === '}') key = ']';
  else if (key === 'Backspace') key = 'Delete';
  else if (key === '+' || key === '=') return '+';
  else if (key === '-' || key === '_') return '-';
  else if (key.length === 1) key = key.toUpperCase();
  return [...parts, key].join('+');
}

const NATIVE = new Set(['Mod+C', 'Mod+X', 'Mod+V']);
const byShortcut = new Map<string, (typeof COMMANDS)[number][]>();
for (const c of COMMANDS) {
  if (c.shortcut && !NATIVE.has(c.shortcut)) byShortcut.set(c.shortcut, [...(byShortcut.get(c.shortcut) ?? []), c]);
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Editor keyboard shortcuts. Never active while typing or while a dialog or menu is open. */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const blocked = (target: EventTarget | null) => {
      const ui = useUi.getState();
      return (
        isTypingTarget(target) ||
        !!ui.dialog ||
        ui.paletteOpen ||
        !!ui.confirmation ||
        !!ui.prompt ||
        (target instanceof Element && !!target.closest('[role="menu"], [role="dialog"], [role="listbox"]'))
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (blocked(e.target)) return;
      const onCanvas = e.target === document.body || (e.target as Element).closest?.('.board-canvas');
      const editor = useEditor.getState();
      // Letters belong to the element being edited, even if its field has not taken focus yet.
      if (editor.editingId && !e.ctrlKey && !e.metaKey && e.key !== 'Escape') return;
      if (e.code === 'Space' && onCanvas) {
        e.preventDefault();
        if (!e.repeat) useInteraction.setState({ spaceDown: true });
        return;
      }
      if (onCanvas) {
        const arrow = ARROWS[e.key];
        if (arrow && editor.selection.length && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          const step = editor.board?.canvas.snapToGrid ? editor.board.canvas.gridSize : e.shiftKey ? 10 : 1;
          return nudge(arrow[0] * step, arrow[1] * step);
        }
        if (e.key === 'Tab' && editor.order.length) {
          e.preventDefault();
          return cycleSelection(e.shiftKey ? -1 : 1);
        }
        if ((e.key === 'Enter' || e.key === 'F2') && editor.selection.length === 1) {
          e.preventDefault();
          return openSelected();
        }
      }
      if (e.key === 'Escape') {
        if (editor.croppingId) return;
        if (editor.editingId) return stopEditing();
        if (useTools.getState().tool !== 'select') return setTool('select');
        if (editor.selection.length) return select([]);
        if (useUi.getState().findOpen) useUi.setState({ findOpen: false });
        return;
      }
      const matches = byShortcut.get(signature(e)) ?? (signature(e) === 'Mod+Y' ? byShortcut.get('Mod+Shift+Z') : undefined);
      if (!matches) return;
      // Take over the combination even when it has nothing to act on, or Ctrl+D would bookmark the page.
      e.preventDefault();
      matches.find(isEnabled)?.run();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') useInteraction.setState({ spaceDown: false });
    };
    const onBlur = () => useInteraction.setState({ spaceDown: false });
    const onCopy = (e: ClipboardEvent) => {
      if (!blocked(e.target)) copySelection(e);
    };
    const onCut = (e: ClipboardEvent) => {
      if (!blocked(e.target)) cutSelection(e);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!blocked(e.target)) pasteEvent(e);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
    };
  }, []);
}
