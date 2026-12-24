import { afterEach, describe, expect, it } from 'vitest';
import { sourceStrings } from '../../scripts/i18n.mjs';
import { parseRoute, routeHash, type Route } from '@/app/router';
import { COMMANDS } from '@/features/commands/registry';
import { insertColumn, insertRow, parseTabular, pasteGrid, removeColumn } from '@/features/elements/tableOps';
import { toSvg } from '@/features/import-export/scene/svgBackend';
import { builtInTemplates } from '@/features/templates/library';
import { docToText, isDocEmpty, markup, plainDoc } from '@/features/text/doc';
import { formatBytes } from '@/lib/format';
import { excerpt, fuzzyFilter, fuzzyMatch } from '@/lib/fuzzy';
import { setLanguage, t, tn } from '@/lib/i18n';
import { it as italian } from '@/lib/i18n/it';
import { sanitizeElement } from '@/storage/schema/validate';
import { make } from './helpers';

afterEach(() => setLanguage('en'));

describe('addresses', () => {
  it('survive a round trip', () => {
    const routes: Route[] = [{ page: 'home' }, { page: 'trash' }, { page: 'folder', id: 'f-1' }, { page: 'board', id: 'b-1' }, { page: 'board', id: 'b-1', focus: 'e-1' }];
    for (const r of routes) expect(parseRoute(routeHash(r))).toEqual(r);
  });

  it('fall back to Home when unknown', () => {
    expect(parseRoute('#/nowhere')).toEqual({ page: 'home' });
    expect(parseRoute('')).toEqual({ page: 'home' });
    expect(parseRoute('#/board/')).toEqual({ page: 'home' });
  });
});

describe('search', () => {
  it('ignores case and accents and prefers better matches', () => {
    expect(fuzzyMatch('citta', 'La Città')?.positions).toEqual([3, 4, 5, 6, 7]);
    expect(fuzzyMatch('nb', 'New board')).not.toBeNull();
    expect(fuzzyMatch('xyz', 'New board')).toBeNull();
    const names = ['Export board', 'New board', 'Keyboard shortcuts', 'Board'];
    expect(fuzzyFilter(names.map((name) => ({ name })), 'board', (i) => i.name)[0]!.name).toBe('Board');
  });

  it('shows the words around a match', () => {
    const text = `${'a '.repeat(80)}needle ${'b '.repeat(80)}`;
    expect(excerpt(text, 'needle')).toMatch(/^….*needle.*…$/);
  });
});

describe('text', () => {
  it('converts between plain and rich text', () => {
    expect(docToText(plainDoc('one\ntwo')).trim()).toBe('one\ntwo');
    expect(isDocEmpty(plainDoc('  '))).toBe(true);
    expect(isDocEmpty(markup('- x'))).toBe(false);
  });

  it('formats sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toMatch(/^1\.5 KB$/);
  });
});

describe('tables', () => {
  const table = make('table', { w: 200, columns: [100, 100], rows: [[{ text: 'a', fill: null, align: 'left' }, { text: 'b', fill: null, align: 'left' }]] });

  it('reads cells copied from a spreadsheet', () => {
    expect(parseTabular('a\tb\r\nc\r\n')).toEqual([['a', 'b'], ['c', '']]);
    expect(parseTabular('just a sentence')).toBeNull();
  });

  it('grows to fit what is pasted and always stays rectangular', () => {
    const big = pasteGrid(table, 0, 1, [['1', '2', '3'], ['4', '5', '6']]);
    expect(big.columns).toHaveLength(4);
    expect(big.rows.map((r) => r.map((c) => c.text))).toEqual([['a', '1', '2', '3'], ['', '4', '5', '6']]);
    const smaller = removeColumn(insertRow(insertColumn(table, 1), 0), 0);
    expect(smaller.rows.every((r) => r.length === smaller.columns.length)).toBe(true);
    expect(smaller.columns.reduce((a, b) => a + b, 0)).toBeCloseTo(smaller.w);
  });
});

describe('commands', () => {
  it('have unique ids and no conflicting shortcuts', () => {
    const ids = COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const seen = new Map<string, string[]>();
    for (const c of COMMANDS) if (c.shortcut) seen.set(c.shortcut, [...(seen.get(c.shortcut) ?? []), c.id]);
    // Lock and unlock share a key on purpose: only one of them is ever available.
    expect([...seen.values()].filter((v) => v.length > 1)).toEqual([['arrange.lock', 'arrange.unlock']]);
  });
});

describe('SVG export', () => {
  it('escapes everything a user can type', () => {
    const svg = toSvg(
      [{ k: 'text', x: 0, y: 0, text: '<script>alert("1")</script> & co', font: { family: 'sans', size: 14, weight: 400, italic: false }, fill: '#000000', width: 10 } as never],
      { area: { x: 0, y: 0, w: 10, h: 10 }, scale: 1, background: null, fontCss: '', title: '</title><script>', images: new Map() } as never,
    );
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
  });
});

describe('translations', () => {
  it('cover every string in the interface and the templates', () => {
    const missing = [...sourceStrings().keys()].filter((key) => !(key in italian));
    expect(missing).toEqual([]);
  });

  it('keep the same variables', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [key, value] of Object.entries(italian)) expect(vars(value), key).toBe(vars(key));
  });

  it('switch language and handle plurals', () => {
    expect(tn(1, '{n} board', '{n} boards')).toBe('1 board');
    setLanguage('it');
    expect(t('Settings')).toBe('Impostazioni');
    expect(tn(3, '{n} board', '{n} boards')).toBe('3 lavagne');
  });
});

describe('templates', () => {
  it.each(['en', 'it'] as const)('are complete and valid in %s', (language) => {
    setLanguage(language);
    const templates = builtInTemplates();
    expect(templates).toHaveLength(12);
    for (const template of templates) {
      const ids = new Set(template.elements.map((e) => e.id));
      expect(ids.size).toBe(template.elements.length);
      if (template.id !== templates[0]!.id) expect(template.elements.length).toBeGreaterThan(5);
      for (const el of template.elements) {
        expect(sanitizeElement(el, el.boardId), `${template.name}: ${el.type}`).toEqual(el);
        if (el.type === 'connector') for (const end of [el.from, el.to]) if (end.elementId) expect(ids.has(end.elementId)).toBe(true);
      }
    }
  });
});
