/**
 * Lists every English source string of the interface. The unit tests use it to make sure
 * each one has an Italian entry; run directly to print what is missing.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const SRC = new URL('../src/', import.meta.url).pathname;

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (['tests', 'i18n'].includes(e.name) ? [] : files(join(dir, e.name))) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

/** String literals, including both sides of `a ? 'x' : 'y'`. */
function literals(node) {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isParenthesizedExpression(node)) return literals(node.expression);
  return [];
}

/** Files whose strings reach `t` through a variable, with the properties that hold them. */
const INDIRECT = {
  'features/commands/registry.ts': { calls: { tool: [1], shape: [1], draw: [1] }, props: ['title', 'group'] },
  'features/templates/library.ts': { props: ['name', 'description', 'category'] },
  'features/templates/categories.ts': { all: true },
  'features/settings/SettingsDialog.tsx': { props: ['label', 'name'], consts: ['colors'] },
  'design-system/tokens.ts': { props: ['name'] },
  'features/elements/describe.ts': { consts: ['NAMES'] },
  'features/import-export/ExportDialog.tsx': { props: ['note'] },
  'features/editor/Toolbar.tsx': { props: ['label'] },
  'storage/folders.ts': { calls: { translate: [0] }, props: ['name'] },
};

export function sourceStrings() {
  const found = new Map();
  const add = (text, file) => {
    if (/[A-Za-z]/.test(text) && !found.has(text)) found.set(text, file.slice(SRC.length));
  };
  for (const file of files(SRC)) {
    const rel = file.slice(SRC.length);
    const extra = INDIRECT[rel] ?? {};
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        const args = name === 't' ? [0] : name === 'tn' ? [1, 2] : (extra.calls?.[name] ?? []);
        for (const i of args) if (node.arguments[i]) literals(node.arguments[i]).forEach((s) => add(s, file));
      }
      if (ts.isNewExpression(node) && node.expression.getText() === 'ImportError') node.arguments?.forEach((a) => literals(a).forEach((s) => add(s, file)));
      if (ts.isPropertyAssignment(node) && extra.props?.includes(node.name.getText())) literals(node.initializer).forEach((s) => add(s, file));
      if (ts.isVariableDeclaration(node) && extra.consts?.includes(node.name.getText()) && node.initializer) {
        const all = (n) => (ts.isPropertyAssignment(n) ? literals(n.initializer).forEach((s) => add(s, file)) : ts.forEachChild(n, all));
        all(node.initializer);
      }
      if (ts.isJsxAttribute(node) && node.name.getText() === 'placeholder' && node.initializer && ts.isStringLiteral(node.initializer) && !node.initializer.text.includes('://')) add(node.initializer.text, file);
      if (extra.all && ts.isStringLiteral(node) && !ts.isImportDeclaration(node.parent)) add(node.text, file);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { it } = await import('../src/lib/i18n/it.ts');
  const missing = [...sourceStrings()].filter(([text]) => !(text in it));
  let last = '';
  for (const [text, file] of missing) {
    if (file !== last) console.log(`\n// ${file}`);
    last = file;
    console.log(JSON.stringify(text));
  }
  console.log(`\n${missing.length} missing`);
}
