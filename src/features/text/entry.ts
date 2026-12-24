import { update, useEditor } from '@/stores/editor';
import type { Id } from '@/types/model';
import { isDocEmpty, plainDoc } from './doc';
import type RichTextEditor from './RichTextEditor';

/** What happened between the double click and the moment the text editor is ready. */
export const textEntry: { point: { left: number; top: number } | null; typed: string } = { point: null, typed: '' };

type TextEditorModule = { default: typeof RichTextEditor };

let ready: Promise<TextEditorModule> | null = null;

/** The editor is a chunk of its own; boards warm it up as soon as they are idle. */
export const loadTextEditor = (): Promise<TextEditorModule> => (ready ??= import('./RichTextEditor').catch((error: unknown) => {
  // Lets a later attempt try the network again.
  ready = null;
  throw error;
}));

function appendText(id: Id, typed: string): void {
  update(id, (el) => {
    if (!('content' in el)) return el;
    const added = plainDoc(typed);
    return { ...el, content: isDocEmpty(el.content) ? added : { ...el.content, content: [...(el.content.content ?? []), ...(added.content ?? [])] } };
  });
}

let capturing = false;

function onKeyDown(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.length === 1) textEntry.typed += e.key;
  else if (e.key === 'Enter') textEntry.typed += '\n';
  else if (e.key === 'Backspace') textEntry.typed = textEntry.typed.slice(0, -1);
  else return;
  e.preventDefault();
  e.stopPropagation();
}

export function releaseTyping(): string {
  if (capturing) window.removeEventListener('keydown', onKeyDown, true);
  capturing = false;
  const { typed } = textEntry;
  textEntry.typed = '';
  return typed;
}

/**
 * Keeps what is typed between the start of editing and the moment the editor takes focus,
 * so quick typists lose nothing. Runs for as long as a board is open.
 */
export function watchTextEntry(): () => void {
  const stop = useEditor.subscribe((s, prev) => {
    if (s.editingId === prev.editingId) return;
    const typed = releaseTyping();
    // Editing ended before the editor was ready: the words still go into the element.
    if (typed && prev.editingId) {
      const id = prev.editingId;
      queueMicrotask(() => appendText(id, typed));
    }
    const type = s.editingId && s.elements[s.editingId]?.type;
    if (type !== 'sticky' && type !== 'text' && type !== 'shape') return;
    capturing = true;
    window.addEventListener('keydown', onKeyDown, true);
  });
  return () => {
    stop();
    releaseTyping();
  };
}
