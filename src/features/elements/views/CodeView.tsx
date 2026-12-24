import { Check, Copy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAutoHeight } from '@/hooks/useAutoHeight';
import { t } from '@/lib/i18n';
import { isHighlighterReady, LANGUAGES, loadHighlighter, tokenize } from '@/services/highlight';
import { stopEditing, update, useEditor } from '@/stores/editor';
import { toast } from '@/stores/ui';
import type { CodeElement } from '@/types/model';
import { CODE_HEADER } from '../metrics';



function CopyButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      data-interactive
      className="icon-btn font-sans"
      style={{ '--size': '26px' } as React.CSSProperties}
      aria-label={copied ? t('Copied') : t('Copy code')}
      onClick={() => {
        navigator.clipboard.writeText(code).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          },
          () => toast('error', t('The browser blocked access to the clipboard.')),
        );
      }}
    >
      {copied ? <Check size={14} className="text-success" aria-hidden /> : <Copy size={14} strokeWidth={1.8} aria-hidden />}
    </button>
  );
}

export function CodeView({ el }: { el: CodeElement }) {
  const editing = useEditor((s) => s.editingId === el.id);
  const root = useAutoHeight(el.id);
  const input = useRef<HTMLTextAreaElement>(null);
  const [ready, setReady] = useState(isHighlighterReady);
  useEffect(() => {
    if (ready) return;
    let alive = true;
    loadHighlighter().then(
      () => alive && setReady(true),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [ready]);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  // `ready` re-tokenizes once the grammars have arrived.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lines = useMemo(() => tokenize(el.code, el.language), [el.code, el.language, ready]);
  const label = LANGUAGES.find((l) => l.value === el.language)?.label ?? el.language;
  const save = (code: string) => update(el.id, { code }, { mergeKey: `code:${el.id}` });

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const field = e.currentTarget;
    const { selectionStart: a, selectionEnd: b, value } = field;
    if (e.key === 'Escape') {
      e.stopPropagation();
      return stopEditing();
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', a - 1) + 1;
      if (e.shiftKey || a !== b) {
        const block = value.slice(lineStart, b);
        const next = e.shiftKey ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ');
        field.setRangeText(next, lineStart, b, 'select');
      } else field.setRangeText('  ', a, b, 'end');
      save(field.value);
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a);
      const indent = /^\s*/.exec(line)![0] + (/[{([:]\s*$/.test(line) ? '  ' : '');
      field.setRangeText(`\n${indent}`, a, b, 'end');
      save(field.value);
    }
  };

  return (
    <div ref={root} className="card-el code-el">
      <div className="flex items-center gap-2 border-b border-[var(--c-line)] pr-1.5 pl-3.5 font-sans" style={{ height: CODE_HEADER }}>
        <span className="min-w-0 flex-1 truncate text-label font-medium text-ink">{el.title || label}</span>
        {el.title && <span className="text-caption text-ink-2">{label}</span>}
        <CopyButton code={el.code} />
      </div>
      <div className="code-body" style={el.lineNumbers ? undefined : { gridTemplateColumns: '1fr' }}>
        <div className="col-span-full grid grid-cols-subgrid">
          {/* One grid row per line keeps numbers aligned when a long line wraps. */}
          {lines.map((line, i) => (
            <div key={i} className="contents">
              {el.lineNumbers && <span className="code-lines tnum">{i + 1}</span>}
              <div className="code-text" style={{ gridColumn: el.lineNumbers ? 2 : 1 }}>
                <pre>
                  {line.length
                    ? line.map((tk, j) => (
                        <span key={j} className={tk.color ? `hl-${tk.color}` : undefined}>
                          {tk.text}
                        </span>
                      ))
                    : '\u200b'}
                </pre>
              </div>
            </div>
          ))}
          {editing && (
            <div className="code-text" style={{ gridColumn: el.lineNumbers ? 2 : 1, gridRow: `1 / ${lines.length + 1}` }}>
              <textarea
                ref={input}
                aria-label={t('Code')}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                value={el.code}
                onChange={(e) => save(e.target.value)}
                onKeyDown={onKeyDown}
              />
            </div>
          )}
          {!editing && !el.code && (
            <span className="pointer-events-none text-ink-3" style={{ gridColumn: el.lineNumbers ? 2 : 1, gridRow: 1, paddingLeft: 14 }}>
              {t('Double-click to write code')}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
