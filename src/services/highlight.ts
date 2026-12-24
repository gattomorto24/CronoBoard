import type { CodeColor } from '@/design-system/tokens';

export interface CodeToken {
  text: string;
  color?: CodeColor;
}

export const LANGUAGES: { value: string; label: string }[] = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'bash', label: 'Bash' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'css', label: 'CSS' },
  { value: 'go', label: 'Go' },
  { value: 'xml', label: 'HTML / XML' },
  { value: 'java', label: 'Java' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'json', label: 'JSON' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'php', label: 'PHP' },
  { value: 'python', label: 'Python' },
  { value: 'ruby', label: 'Ruby' },
  { value: 'rust', label: 'Rust' },
  { value: 'sql', label: 'SQL' },
  { value: 'swift', label: 'Swift' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'yaml', label: 'YAML' },
];

const CLASSES: Record<string, CodeColor> = {
  keyword: 'keyword',
  'selector-tag': 'keyword',
  name: 'keyword',
  string: 'string',
  regexp: 'string',
  addition: 'string',
  number: 'number',
  literal: 'number',
  symbol: 'number',
  bullet: 'number',
  title: 'title',
  section: 'title',
  'selector-class': 'title',
  'selector-id': 'title',
  type: 'type',
  built_in: 'type',
  comment: 'comment',
  quote: 'comment',
  attr: 'attr',
  attribute: 'attr',
  property: 'attr',
  variable: 'attr',
  'template-variable': 'attr',
  meta: 'meta',
  doctag: 'meta',
};

interface HastNode {
  type: string;
  value?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

type Lowlight = { highlight: (language: string, code: string) => HastNode; registered: (name: string) => boolean };
let engine: Lowlight | null = null;
let loading: Promise<Lowlight> | null = null;

/** Grammars are ~80 kB, so they load the first time a board shows a code block. */
export function loadHighlighter(): Promise<Lowlight> {
  loading ??= import('lowlight').then(({ createLowlight, common }) => {
    engine = createLowlight(common) as unknown as Lowlight;
    return engine;
  });
  return loading;
}

export const isHighlighterReady = () => engine !== null;

function flatten(node: HastNode, color: CodeColor | undefined, out: CodeToken[]): void {
  if (node.type === 'text') {
    out.push(color ? { text: node.value ?? '', color } : { text: node.value ?? '' });
    return;
  }
  const own = node.properties?.className?.map((c) => CLASSES[c.replace(/^hljs-/, '')]).find(Boolean) ?? color;
  node.children?.forEach((child) => flatten(child, own, out));
}

/** Coloured tokens, one array per line. Falls back to plain text until the grammars are loaded. */
export function tokenize(code: string, language: string): CodeToken[][] {
  const tokens: CodeToken[] = [];
  if (engine && language !== 'plaintext' && engine.registered(language) && code.length < 60_000) {
    flatten(engine.highlight(language, code), undefined, tokens);
  } else tokens.push({ text: code });
  const lines: CodeToken[][] = [[]];
  for (const token of tokens) {
    token.text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines.at(-1)!.push({ ...token, text: part });
    });
  }
  return lines;
}
