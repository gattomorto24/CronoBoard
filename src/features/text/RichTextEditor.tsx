import type { Editor } from '@tiptap/react';
import { EditorContent, useEditor as useTiptap } from '@tiptap/react';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { sanitizeDoc } from '@/storage/schema/richtext';
import { stopEditing } from '@/stores/editor';
import type { RichNode } from '@/types/model';
import { releaseTyping, textEntry } from './entry';
import { richTextExtensions } from './extensions';

/** The editor currently receiving input, so the format bar and inspector can drive it. */
export const useActiveText = create<{ editor: Editor | null }>(() => ({ editor: null }));

interface Props {
  doc: RichNode;
  placeholder: string;
  label: string;
  onChange: (doc: RichNode) => void;
}

export default function RichTextEditor({ doc, placeholder, label, onChange }: Props) {
  const emit = useRef(onChange);
  useEffect(() => {
    emit.current = onChange;
  }, [onChange]);

  const editor = useTiptap({
    extensions: richTextExtensions(placeholder),
    content: doc,
    // Synchronous first render: the static view is replaced in the same frame.
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: 'rich', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, spellcheck: 'true' },
      handleKeyDown: (_view, event) => {
        if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
          event.preventDefault();
          event.stopPropagation();
          stopEditing();
          document.querySelector<HTMLElement>('.board-canvas')?.focus();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => emit.current(sanitizeDoc(e.getJSON())),
  });

  useEffect(() => {
    // TipTap may discard its first instance when the commit is delayed; the next one runs this again.
    if (editor.isDestroyed) return;
    // The caret goes where the double click was; anywhere else, to the end.
    const { point } = textEntry;
    textEntry.point = null;
    const at = point && editor.view.posAtCoords(point);
    editor.commands.setTextSelection(at ? at.pos : editor.state.doc.content.size);
    // TipTap's own focus command waits a frame, long enough to lose a keystroke.
    editor.view.dom.focus({ preventScroll: true });
    releaseTyping().split('\n').forEach((line, i) => {
      if (i) editor.commands.splitBlock();
      if (line) editor.commands.insertContent({ type: 'text', text: line });
    });
  }, [editor]);

  useEffect(() => {
    if (editor.isDestroyed) return;
    useActiveText.setState({ editor });
    return () => {
      if (useActiveText.getState().editor === editor) useActiveText.setState({ editor: null });
    };
  }, [editor]);

  return <EditorContent editor={editor} className="w-full" />;
}
