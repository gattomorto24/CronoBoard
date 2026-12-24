import { Extension } from '@tiptap/core';
import Highlight from '@tiptap/extension-highlight';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { cssColor } from '@/design-system/tokens';
import { colorFromCss, safeHref } from '@/storage/schema/richtext';

/** Text colour and size. Colours are stored as palette tokens so they follow the theme. */
const TokenTextStyle = Extension.create({
  name: 'tokenTextStyle',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          color: {
            default: null,
            parseHTML: (el) => colorFromCss(el.dataset['color'] ?? ''),
            renderHTML: ({ color }) =>
              color ? { 'data-color': color as string, style: `color: ${cssColor(color as string)}` } : {},
          },
          fontSize: {
            default: null,
            parseHTML: (el) => (/^[\d.]+px$/.test(el.style.fontSize) ? el.style.fontSize : null),
            renderHTML: ({ fontSize }) => (fontSize ? { style: `font-size: ${fontSize as string}` } : {}),
          },
        },
      },
    ];
  },
});

const TokenHighlight = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: 'yellow',
        parseHTML: (el) => colorFromCss(el.dataset['color'] ?? '') ?? 'yellow',
        renderHTML: ({ color }) => ({ 'data-color': color as string, style: `--mark: ${cssColor(color as string)}` }),
      },
    };
  },
});

export const richTextExtensions = (placeholder: string) => [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    dropcursor: false,
    gapcursor: false,
    trailingNode: false,
    link: {
      openOnClick: false,
      autolink: true,
      protocols: ['mailto', 'tel'],
      isAllowedUri: (url) => safeHref(/^[a-z][\w+.-]*:/i.test(url) ? url : `https://${url}`) !== null,
      HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
    },
  }),
  TextStyle,
  TokenTextStyle,
  TokenHighlight,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder, emptyNodeClass: 'is-placeholder', showOnlyCurrent: true }),
];
