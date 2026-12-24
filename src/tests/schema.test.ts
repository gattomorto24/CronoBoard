import { describe, expect, it } from 'vitest';
import { markup } from '@/features/text/doc';
import { migrateDocument, migrations, NewerSchemaError } from '@/storage/schema/migrations';
import { colorFromCss, safeHref, sanitizeDoc } from '@/storage/schema/richtext';
import { sanitizeBoard, sanitizeCanvas, sanitizeElement } from '@/storage/schema/validate';
import { SCHEMA_VERSION, type ElementType, type RichNode } from '@/types/model';
import { BOARD, make } from './helpers';

const TYPES: ElementType[] = ['sticky', 'text', 'shape', 'connector', 'drawing', 'image', 'file', 'checklist', 'table', 'code'];

describe('imported elements', () => {
  it.each(TYPES)('keeps a valid %s exactly as it was', (type) => {
    const el = make(type, type === 'image' || type === 'file' ? { assetId: 'asset-1' } : {});
    if (el.type === 'drawing') el.strokes = [{ brush: 'pen', color: 'ink', size: 4, opacity: 1, points: [[0, 0, 0.5], [10, 10, 0.7]] }];
    expect(sanitizeElement(JSON.parse(JSON.stringify(el)), BOARD)).toEqual(el);
  });

  it('refuses unknown types and ids that could be used as paths', () => {
    expect(sanitizeElement({ type: 'iframe', id: 'a' }, BOARD)).toBeNull();
    expect(sanitizeElement({ ...make('sticky'), id: '../../etc' }, BOARD)).toBeNull();
    expect(sanitizeElement(null, BOARD)).toBeNull();
    expect(sanitizeElement('sticky', BOARD)).toBeNull();
  });

  it('repairs numbers and colours instead of trusting them', () => {
    const el = sanitizeElement(
      { ...make('sticky'), x: Number.NaN, w: -40, opacity: 9, rotation: Infinity, color: 'url(https://evil.example)', text: { size: 1e9, font: 'comic' } },
      BOARD,
    )!;
    expect(el).toMatchObject({ x: 0, opacity: 1, rotation: 0, color: '#FFF1A8' });
    expect(el.w).toBeGreaterThan(0);
    if (el.type === 'sticky') expect(el.text).toMatchObject({ size: 400, font: 'sans' });
  });

  it('always moves elements to the board they are loaded into', () => {
    expect(sanitizeElement({ ...make('text'), boardId: 'someone-else' }, BOARD)?.boardId).toBe(BOARD);
  });

  it('repairs boards and canvas settings', () => {
    expect(sanitizeCanvas({ grid: 'hexagons', gridSize: -3 })).toMatchObject({ grid: 'dots' });
    expect(sanitizeCanvas({ gridSize: -3 }).gridSize).toBeGreaterThan(0);
    expect(sanitizeBoard({})).toBeNull();
    expect(sanitizeBoard({ id: 'b1', name: 42, color: 'chartreuse' })).toMatchObject({ id: 'b1', color: 'blue' });
  });
});

describe('rich text', () => {
  const doc = (node: RichNode): RichNode => ({ type: 'doc', content: [node] });
  const linked = (href: string) => doc({ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }] });

  it('only lets harmless links through', () => {
    expect(safeHref('https://example.com')).toBe('https://example.com');
    expect(safeHref('mailto:a@example.com')).toBe('mailto:a@example.com');
    for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,<script>', 'vbscript:x', 'file:///etc/passwd', 5]) expect(safeHref(bad)).toBeNull();
    expect(sanitizeDoc(linked('javascript:alert(1)')).content![0]!.content![0]).toEqual({ type: 'text', text: 'x' });
  });

  it('drops nodes, marks and attributes it does not know', () => {
    const dirty = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'x', onerror: 'alert(1)' } },
        { type: 'paragraph', attrs: { style: 'x', textAlign: 'center' }, content: [{ type: 'text', text: '<b>hi</b>', marks: [{ type: 'script' }, { type: 'bold' }] }] },
      ],
    };
    expect(sanitizeDoc(dirty)).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: '<b>hi</b>', marks: [{ type: 'bold' }] }] }],
    });
  });

  it('stops at absurd nesting', () => {
    let node: RichNode = { type: 'paragraph' };
    for (let i = 0; i < 500; i++) node = { type: 'blockquote', content: [node] };
    expect(JSON.stringify(sanitizeDoc(doc(node))).length).toBeLessThan(1000);
  });

  it('returns an empty document for anything else', () => {
    for (const bad of [null, 'text', { type: 'doc' }, { type: 'doc', content: [{ type: 'text', text: 'loose' }] }]) {
      expect(sanitizeDoc(bad)).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    }
  });

  it('stores palette colours as tokens', () => {
    expect(colorFromCss('var(--c-red)')).toBe('red');
    expect(colorFromCss('#12ab34')).toBe('#12ab34');
    expect(colorFromCss('expression(alert(1))')).toBeNull();
  });

  it('leaves template text untouched', () => {
    const source = markup('# Title\n- one\n- two\n[x] done\n> quote\n**b** _i_ ==h== `c` [l](https://example.com)');
    expect(sanitizeDoc(source)).toEqual(source);
  });
});

describe('migrations', () => {
  const raw = { board: { id: 'b' }, elements: [{ id: 'e', kind: 'note' }] };

  it('runs every step in order', () => {
    const steps = {
      1: (d: typeof raw) => ({ ...d, board: { ...d.board, steps: ['1→2'] } }),
      2: (d: { board: Record<string, unknown>; elements: Record<string, unknown>[] }) => ({ ...d, board: { ...d.board, steps: [...(d.board['steps'] as string[]), '2→3'] } }),
    } as unknown as typeof migrations;
    expect(migrateDocument(raw, 1, { target: 3, steps }).board['steps']).toEqual(['1→2', '2→3']);
    expect(migrateDocument(raw, 2, { target: 3, steps: { 2: (d) => d } })).toEqual(raw);
  });

  it('refuses documents from the future and gaps in the chain', () => {
    expect(() => migrateDocument(raw, SCHEMA_VERSION + 1)).toThrow(NewerSchemaError);
    expect(() => migrateDocument(raw, 1, { target: 3, steps: {} })).toThrow('Missing migration');
  });

  it('has a step for every published version', () => {
    for (let v = 1; v < SCHEMA_VERSION; v++) expect(migrations[v]).toBeTypeOf('function');
  });
});
