import { useEditorState, type Editor } from '@tiptap/react';
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Pilcrow,
  SquareCode,
  Strikethrough,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  TextQuote,
  Type,
  Underline,
  Unlink,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SwatchButton } from '@/components/ui/ColorPicker';
import { Menu, type MenuEntry } from '@/components/ui/Menu';
import { Popover } from '@/components/ui/Popover';
import { Tooltip } from '@/components/ui/Tooltip';
import { SOLID_SWATCHES } from '@/design-system/tokens';
import { t } from '@/lib/i18n';
import { clamp } from '@/lib/math';
import { safeHref } from '@/storage/schema/richtext';
import { useViewport } from '@/stores/viewport';
import { useActiveText } from './RichTextEditor';

const SIZES = [12, 14, 16, 18, 20, 24, 32, 40, 56, 72];

function ToolButton({
  icon: Icon,
  label,
  shortcut,
  active = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip label={label} shortcut={shortcut} side="top">
      <button
        type="button"
        className="icon-btn"
        style={{ '--size': '30px' } as React.CSSProperties}
        aria-label={label}
        aria-pressed={active}
        data-active={active}
        onClick={onClick}
      >
        <Icon size={16} strokeWidth={2} aria-hidden />
      </button>
    </Tooltip>
  );
}

function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const current = (editor.getAttributes('link')['href'] as string | undefined) ?? '';
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      className="flex w-64 items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const raw = String(new FormData(e.currentTarget).get('href') ?? '').trim();
        if (!raw) {
          editor.chain().focus().extendMarkRange('link').unsetLink().run();
          return onDone();
        }
        const href = safeHref(/^[a-z][\w+.-]*:/i.test(raw) ? raw : `https://${raw}`);
        if (!href) return setInvalid(true);
        editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
        onDone();
      }}
    >
      <input
        name="href"
        className="field"
        defaultValue={current}
        autoFocus
        aria-label={t('Link address')}
        aria-invalid={invalid}
        placeholder="https://"
        onKeyDown={(e) => e.stopPropagation()}
        onChange={() => setInvalid(false)}
      />
      <button type="submit" className="btn btn-primary">
        {t('Apply')}
      </button>
      {current && (
        <button
          type="button"
          className="icon-btn"
          aria-label={t('Remove link')}
          onClick={() => {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            onDone();
          }}
        >
          <Unlink size={15} aria-hidden />
        </button>
      )}
    </form>
  );
}

function Controls({ editor }: { editor: Editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      highlight: (e.getAttributes('highlight')['color'] as string | undefined) ?? null,
      color: (e.getAttributes('textStyle')['color'] as string | undefined) ?? null,
      size: (e.getAttributes('textStyle')['fontSize'] as string | undefined) ?? null,
      link: e.isActive('link'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      quote: e.isActive('blockquote'),
      block: e.isActive('codeBlock'),
      heading: [1, 2, 3].find((level) => e.isActive('heading', { level })) ?? 0,
      align: ((['center', 'right'] as const).find((a) => e.isActive({ textAlign: a })) ?? 'left') as 'left' | 'center' | 'right',
    }),
  });
  const run = () => editor.chain().focus();

  const blocks: MenuEntry[] = [
    { label: t('Paragraph'), icon: Pilcrow, checked: !s.heading && !s.quote && !s.block, onSelect: () => run().setParagraph().run() },
    { label: t('Heading 1'), icon: Heading1, checked: s.heading === 1, onSelect: () => run().toggleHeading({ level: 1 }).run() },
    { label: t('Heading 2'), icon: Heading2, checked: s.heading === 2, onSelect: () => run().toggleHeading({ level: 2 }).run() },
    { label: t('Heading 3'), icon: Heading3, checked: s.heading === 3, onSelect: () => run().toggleHeading({ level: 3 }).run() },
    { type: 'separator' },
    { label: t('Quote'), icon: TextQuote, checked: s.quote, onSelect: () => run().toggleBlockquote().run() },
    { label: t('Code block'), icon: SquareCode, checked: s.block, onSelect: () => run().toggleCodeBlock().run() },
  ];
  const sizes: MenuEntry[] = [
    { label: t('Automatic'), checked: !s.size, onSelect: () => run().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run() },
    { type: 'separator' },
    ...SIZES.map((n): MenuEntry => ({
      label: `${n}`,
      checked: s.size === `${n}px`,
      onSelect: () => run().setMark('textStyle', { fontSize: `${n}px` }).run(),
    })),
  ];
  const AlignIcon = { left: TextAlignStart, center: TextAlignCenter, right: TextAlignEnd }[s.align];
  const nextAlign = { left: 'center', center: 'right', right: 'left' }[s.align]!;
  const HeadingIcon = [Type, Heading1, Heading2, Heading3][s.heading]!;
  const divider = <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />;

  return (
    <>
      <Menu
        side="top"
        items={blocks}
        trigger={
          <button type="button" className="icon-btn" style={{ '--size': '30px' } as React.CSSProperties} aria-label={t('Text style')}>
            <HeadingIcon size={16} strokeWidth={2} aria-hidden />
          </button>
        }
      />
      <Menu
        side="top"
        items={sizes}
        trigger={
          <button type="button" className="icon-btn tnum w-auto px-2 text-label font-medium" style={{ width: 'auto', '--size': '30px' } as React.CSSProperties} aria-label={t('Font size')}>
            {s.size ? Number.parseFloat(s.size) : t('Auto')}
          </button>
        }
      />
      {divider}
      <ToolButton icon={Bold} label={t('Bold')} shortcut="Mod+B" active={s.bold} onClick={() => run().toggleBold().run()} />
      <ToolButton icon={Italic} label={t('Italic')} shortcut="Mod+I" active={s.italic} onClick={() => run().toggleItalic().run()} />
      <ToolButton icon={Underline} label={t('Underline')} shortcut="Mod+U" active={s.underline} onClick={() => run().toggleUnderline().run()} />
      <ToolButton icon={Strikethrough} label={t('Strikethrough')} shortcut="Mod+Shift+S" active={s.strike} onClick={() => run().toggleStrike().run()} />
      <ToolButton icon={Code} label={t('Inline code')} shortcut="Mod+E" active={s.code} onClick={() => run().toggleCode().run()} />
      <Popover
        label={t('Colour')}
        side="top"
        trigger={
          <button type="button" className="icon-btn" style={{ '--size': '30px' } as React.CSSProperties} aria-label={t('Colour and highlight')}>
            <Highlighter size={16} strokeWidth={2} aria-hidden />
          </button>
        }
      >
        <div className="flex w-[196px] flex-col gap-2">
          <span className="text-caption text-ink-2">{t('Text')}</span>
          <div className="grid grid-cols-6 gap-2">
            {SOLID_SWATCHES.map((sw) => (
              <SwatchButton
                key={sw.value}
                swatch={sw}
                selected={(s.color ?? 'ink') === sw.value}
                onSelect={() =>
                  sw.value === 'ink'
                    ? run().setMark('textStyle', { color: null }).removeEmptyTextStyle().run()
                    : run().setMark('textStyle', { color: sw.value }).run()
                }
              />
            ))}
          </div>
          <span className="mt-1 flex items-center justify-between text-caption text-ink-2">
            {t('Highlight')}
            {s.highlight && (
              <button type="button" className="text-accent-ink" onClick={() => run().unsetHighlight().run()}>
                {t('Remove')}
              </button>
            )}
          </span>
          <div className="grid grid-cols-6 gap-2">
            {SOLID_SWATCHES.filter((sw) => !['ink', 'gray', 'violet', 'red'].includes(sw.value)).map((sw) => (
              <SwatchButton
                key={sw.value}
                swatch={sw}
                selected={s.highlight === sw.value}
                onSelect={() => run().setHighlight({ color: sw.value }).run()}
              />
            ))}
          </div>
        </div>
      </Popover>
      <Popover
        label={t('Link')}
        side="top"
        open={linkOpen}
        onOpenChange={setLinkOpen}
        trigger={
          <button type="button" className="icon-btn" style={{ '--size': '30px' } as React.CSSProperties} data-active={s.link} aria-label={t('Link')}>
            <Link2 size={16} strokeWidth={2} aria-hidden />
          </button>
        }
      >
        <LinkForm editor={editor} onDone={() => setLinkOpen(false)} />
      </Popover>
      {divider}
      <ToolButton icon={List} label={t('Bulleted list')} shortcut="Mod+Shift+8" active={s.bullet} onClick={() => run().toggleBulletList().run()} />
      <ToolButton icon={ListOrdered} label={t('Numbered list')} shortcut="Mod+Shift+7" active={s.ordered} onClick={() => run().toggleOrderedList().run()} />
      <ToolButton icon={ListChecks} label={t('To-do list')} shortcut="Mod+Shift+9" active={s.task} onClick={() => run().toggleTaskList().run()} />
      <ToolButton icon={AlignIcon} label={t('Alignment')} onClick={() => run().setTextAlign(nextAlign).run()} />
    </>
  );
}

/** Appears next to selected text. On small screens it docks above the bottom toolbar. */
export function FormatBar() {
  const editor = useActiveText((s) => s.editor);
  return editor ? <FloatingBar key={editor.instanceId} editor={editor} /> : null;
}

function FloatingBar({ editor }: { editor: Editor }) {
  const bar = useRef<HTMLDivElement>(null);
  const [pressing, setPressing] = useState(false);
  const { from, to } = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ from: e.state.selection.from, to: e.state.selection.to }),
  });
  const { x, y, zoom, width } = useViewport();
  const docked = width < 640;
  const visible = docked || (from !== to && !pressing);

  // Wait for the pointer to come up, so the bar never appears under a drag-selection.
  useEffect(() => {
    const down = (e: PointerEvent) => setPressing(editor.view.dom.contains(e.target as Node));
    const up = () => setPressing(false);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
    };
  }, [editor]);

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || docked || !visible) return;
    const a = editor.view.coordsAtPos(from);
    const b = editor.view.coordsAtPos(to, -1);
    const middle = a.top === b.top ? (a.left + b.right) / 2 : (editor.view.dom.getBoundingClientRect().left + editor.view.dom.getBoundingClientRect().right) / 2;
    const { offsetWidth: w, offsetHeight: h } = el;
    const above = a.top - h - 10;
    el.style.left = `${clamp(middle - w / 2, 8, window.innerWidth - w - 8)}px`;
    el.style.top = `${above > 60 ? above : Math.min(b.bottom + 10, window.innerHeight - h - 8)}px`;
  }, [editor, from, to, x, y, zoom, docked, visible]);

  if (!visible) return null;
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label={t('Text formatting')}
      data-overlay-ui
      data-state="open"
      className={`material anim-pop z-50 flex items-center gap-0.5 rounded-menu p-1 ${
        docked ? 'absolute inset-x-2 bottom-[calc(76px+env(safe-area-inset-bottom))] overflow-x-auto' : 'fixed'
      }`}
      // Buttons must not steal focus: the text selection would disappear.
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      }}
    >
      <Controls editor={editor} />
    </div>
  );
}
