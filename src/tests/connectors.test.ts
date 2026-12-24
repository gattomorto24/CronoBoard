import { describe, expect, it } from 'vitest';
import { facingSide, headPath, midpoint, outlinePoint, routeConnector } from '@/features/connectors/route';
import type { ConnectorKind } from '@/types/model';
import { lookupIn, make } from './helpers';

const a = make('shape', { shape: 'rectangle', x: 0, y: 0, w: 100, h: 100 });
const b = make('shape', { shape: 'rectangle', x: 300, y: 0, w: 100, h: 100 });
const link = (kind: ConnectorKind, over = {}) =>
  make('connector', { kind, from: { elementId: a.id, anchor: 'auto', x: 0, y: 0 }, to: { elementId: b.id, anchor: 'auto', x: 0, y: 0 }, ...over });

describe('connectors', () => {
  it('leaves from the sides that face each other', () => {
    expect(facingSide(a, b)).toBe('right');
    expect(facingSide(b, a)).toBe('left');
    expect(facingSide(a, { ...a, y: 400 })).toBe('bottom');
  });

  it.each(['straight', 'curved', 'elbow'] as const)('joins both elements with a %s line', (kind) => {
    const { points, d } = routeConnector(link(kind), lookupIn([a, b]));
    expect(d).toMatch(/^M/);
    expect(d).not.toContain('NaN');
    expect(points[0]!.x).toBeGreaterThanOrEqual(100);
    expect(points[0]!.x).toBeLessThan(115);
    expect(points.at(-1)!.x).toBeLessThanOrEqual(300);
    expect(points.at(-1)!.x).toBeGreaterThan(285);
  });

  it('follows an element that moves', () => {
    const moved = { ...b, y: 500 };
    const end = routeConnector(link('straight'), lookupIn([a, moved])).points.at(-1)!;
    expect(end.y).toBeGreaterThan(400);
  });

  it('falls back to the stored position when the target is gone', () => {
    const c = link('straight', { to: { elementId: 'deleted', anchor: 'auto', x: 250, y: 40 } });
    expect(routeConnector(c, lookupIn([a])).points.at(-1)).toMatchObject({ x: 250, y: 40 });
  });

  it('elbow lines only turn at right angles', () => {
    const { points } = routeConnector(link('elbow'), lookupIn([a, { ...b, y: 260 }]));
    points.slice(1).forEach((p, i) => {
      const q = points[i]!;
      expect(Math.min(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBeLessThan(12);
    });
  });

  it('touches the visible outline of round and pointed shapes', () => {
    const circle = make('shape', { shape: 'circle', x: 0, y: 0, w: 100, h: 100 });
    expect(outlinePoint(circle, { x: 50, y: 900 }).y).toBeCloseTo(100);
    const p = outlinePoint(circle, { x: 950, y: 950 });
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeCloseTo(50);
    const diamond = make('shape', { shape: 'diamond', x: 0, y: 0, w: 100, h: 100 });
    expect(outlinePoint(diamond, { x: 950, y: 950 }).x).toBeCloseTo(75);
  });

  it('puts the label half way and draws no arrow when there is none', () => {
    expect(midpoint([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 30 }])).toMatchObject({ x: 10, y: 10 });
    expect(headPath('none', { x: 0, y: 0 }, { x: 1, y: 0 }, 2)).toBe('');
    expect(headPath('arrow', { x: 0, y: 0 }, { x: 1, y: 0 }, 2)).toMatch(/^M/);
  });
});
