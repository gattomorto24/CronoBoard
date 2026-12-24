import { memo, type ReactNode } from 'react';
import { cssColor } from '@/design-system/tokens';
import { t } from '@/lib/i18n';
import { IS_APPLE } from '@/lib/platform';
import type { RichMark, RichNode } from '@/types/model';

/**
 * Renders a stored document without mounting an editor. Output is built from React
 * elements, never from HTML strings, so document content cannot inject markup.
 */

function openLink(event: React.MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const touch = matchMedia('(pointer: coarse)').matches;
  if (event.metaKey || event.ctrlKey || touch) window.open(event.currentTarget.href, '_blank', 'noopener,noreferrer');
}

function withMarks(text: ReactNode, marks: RichMark[] | undefined): ReactNode {
  return (marks ?? []).reduceRight<ReactNode>((child, mark) => {
    const attrs = mark.attrs ?? {};
    switch (mark.type) {
      case 'bold':
        return <strong>{child}</strong>;
      case 'italic':
        return <em>{child}</em>;
      case 'underline':
        return <u>{child}</u>;
      case 'strike':
        return <s>{child}</s>;
      case 'code':
        return <code>{child}</code>;
      case 'highlight':
        return (
          <mark style={{ '--mark': cssColor(String(attrs['color'] ?? 'yellow')) } as React.CSSProperties}>{child}</mark>
        );
      case 'link':
        return (
          <a href={String(attrs['href'])} onClick={openLink} draggable={false} title={t(IS_APPLE ? '⌘-click to open' : 'Ctrl-click to open')}>
            {child}
          </a>
        );
      case 'textStyle': {
        const color = attrs['color'] as string | undefined;
        const fontSize = attrs['fontSize'] as string | undefined;
        return <span style={{ ...(color ? { color: cssColor(color) } : {}), ...(fontSize ? { fontSize } : {}) }}>{child}</span>;
      }
      default:
        return child;
    }
  }, text);
}

function renderNode(node: RichNode, key: number): ReactNode {
  const children = node.content?.map(renderNode);
  const align = node.attrs?.['textAlign'] as React.CSSProperties['textAlign'] | undefined;
  const style = align ? { textAlign: align } : undefined;
  switch (node.type) {
    case 'text':
      return <span key={key}>{withMarks(node.text, node.marks)}</span>;
    case 'hardBreak':
      return <br key={key} />;
    case 'paragraph':
      return (
        <p key={key} style={style}>
          {children?.length ? children : <br />}
        </p>
      );
    case 'heading': {
      const Tag = `h${Number(node.attrs?.['level'] ?? 2)}` as 'h1' | 'h2' | 'h3';
      return (
        <Tag key={key} style={style}>
          {children?.length ? children : <br />}
        </Tag>
      );
    }
    case 'bulletList':
      return <ul key={key}>{children}</ul>;
    case 'orderedList': {
      const start = Number(node.attrs?.['start'] ?? 1);
      return (
        <ol key={key} style={start === 1 ? undefined : { counterReset: `item ${start - 1}` }}>
          {children}
        </ol>
      );
    }
    case 'listItem':
      return <li key={key}>{children}</li>;
    case 'taskList':
      return (
        <ul key={key} data-type="taskList">
          {children}
        </ul>
      );
    case 'taskItem': {
      const checked = node.attrs?.['checked'] === true;
      return (
        <li key={key} data-checked={checked}>
          <label>
            <input type="checkbox" checked={checked} readOnly tabIndex={-1} style={{ pointerEvents: 'none' }} />
          </label>
          <div>{children}</div>
        </li>
      );
    }
    case 'blockquote':
      return <blockquote key={key}>{children}</blockquote>;
    case 'codeBlock':
      return (
        <pre key={key}>
          <code>{children}</code>
        </pre>
      );
    case 'horizontalRule':
      return <hr key={key} />;
    default:
      return null;
  }
}

export const RichTextView = memo(function RichTextView({ doc, placeholder }: { doc: RichNode; placeholder?: string | undefined }) {
  return (
    <div className="rich">
      {placeholder ? (
        <p className="is-placeholder" data-placeholder={placeholder}>
          <br />
        </p>
      ) : (
        doc.content?.map(renderNode)
      )}
    </div>
  );
});
