import { describe, expect, it } from 'vitest';
import { align, distribute, reorder } from '@/features/canvas/logic/arrange';
import { boundsOf, elementBounds, touchesArea } from '@/features/canvas/logic/bounds';
import { snapEdge, snapMove } from '@/features/canvas/logic/snapping';
import { applyBox, resizeRect, rotateAround, scaleElement, translate } from '@/features/canvas/logic/transform';
import { rotatePoint } from '@/lib/geometry';
import { lookupIn, make } from './helpers';

const none = { keepRatio: false, fromCenter: false };
const min = { w: 10, h: 10 };
const start = { x: 0, y: 0, w: 100, h: 50 };

describe('resizing', () => {
  it('moves only the dragged corner', () => {
    expect(resizeRect(start, 0, 'se', { x: 150, y: 90 }, min, none)).toEqual({ x: 0, y: 0, w: 150, h: 90 });
    expect(resizeRect(start, 0, 'nw', { x: 20, y: 10 }, min, none)).toEqual({ x: 20, y: 10, w: 80, h: 40 });
  });

  it('never collapses below the minimum', () => {
    expect(resizeRect(start, 0, 'e', { x: -500, y: 0 }, min, none)).toEqual({ x: 0, y: 0, w: 10, h: 50 });
  });

  it('keeps proportions', () => {
    const r = resizeRect(start, 0, 'se', { x: 200, y: 60 }, min, { ...none, keepRatio: true });
    expect(r.w / r.h).toBeCloseTo(2);
    expect(r.w).toBe(200);
  });

  it('grows on both sides from the centre', () => {
    expect(resizeRect(start, 0, 'e', { x: 120, y: 25 }, min, { ...none, fromCenter: true })).toEqual({ x: -20, y: 0, w: 140, h: 50 });
  });

  it('leaves the opposite corner still when rotated', () => {
    const rotation = 30;
    const corner = (r: typeof start) => rotatePoint({ x: r.x, y: r.y }, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, rotation);
    const before = corner(start);
    const after = corner(resizeRect(start, rotation, 'se', { x: 180, y: 160 }, min, none));
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('spreads a table over its new width and never stretches text', () => {
    const table = make('table', { w: 300, h: 90, columns: [100, 200] });
    expect(applyBox(table, { x: 0, y: 0, w: 600, h: 500 })).toMatchObject({ w: 600, h: 90, columns: [200, 400] });
    const text = make('text', { w: 200, h: 40 });
    expect(applyBox(text, { x: 5, y: 5, w: 400, h: 400 })).toMatchObject({ w: 400, h: 40 });
  });

  it('scales a selection, connectors included', () => {
    const from = { x: 0, y: 0, w: 100, h: 100 };
    const to = { x: 0, y: 0, w: 200, h: 200 };
    expect(scaleElement(make('shape', { x: 50, y: 50, w: 20, h: 20 }), from, to)).toMatchObject({ x: 100, y: 100, w: 40, h: 40 });
    const line = scaleElement(make('connector', { from: { elementId: null, anchor: 'auto', x: 10, y: 10 }, to: { elementId: null, anchor: 'auto', x: 90, y: 40 } }), from, to);
    expect(line.to).toMatchObject({ x: 180, y: 80 });
  });

  it('keeps a circle round when a selection is stretched', () => {
    const circle = scaleElement(make('shape', { shape: 'circle', w: 40, h: 40 }), { x: 0, y: 0, w: 40, h: 40 }, { x: 0, y: 0, w: 200, h: 80 });
    expect(circle.w).toBe(circle.h);
  });
});

describe('moving and rotating', () => {
  it('moves connectors by their ends', () => {
    const c = make('connector', { from: { elementId: null, anchor: 'auto', x: 0, y: 0 }, to: { elementId: null, anchor: 'auto', x: 10, y: 0 } });
    expect(translate(c, 5, 7)).toMatchObject({ from: { x: 5, y: 7 }, to: { x: 15, y: 7 } });
  });

  it('turns an element around a pivot and back to the same place', () => {
    const el = make('shape', { x: 100, y: 0, w: 20, h: 20 });
    const turned = rotateAround(el, { x: 0, y: 0 }, 90);
    expect(turned.rotation).toBe(90);
    const back = rotateAround(turned, { x: 0, y: 0 }, -90);
    expect(back.rotation).toBe(0);
    expect(back.x).toBeCloseTo(el.x);
    expect(back.y).toBeCloseTo(el.y);
  });
});

describe('snapping', () => {
  const target = { x: 200, y: 100, w: 100, h: 100 };

  it('aligns to a nearby edge and explains it with a guide', () => {
    const r = snapMove({ x: 196, y: 400, w: 50, h: 50 }, [target], 6);
    expect(r.dx).toBe(4);
    expect(r.dy).toBe(0);
    expect(r.guides).toContainEqual(expect.objectContaining({ kind: 'line', axis: 'x', at: 200 }));
  });

  it('aligns centres', () => {
    expect(snapMove({ x: 223, y: 400, w: 50, h: 50 }, [target], 6).dx).toBe(2);
  });

  it('does nothing outside the threshold', () => {
    expect(snapMove({ x: 500, y: 500, w: 50, h: 50 }, [target], 6)).toEqual({ dx: 0, dy: 0, guides: [] });
  });

  it('evens out the space between neighbours', () => {
    const row = [
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 140, y: 0, w: 100, h: 100 },
    ];
    expect(snapMove({ x: 283, y: 0, w: 70, h: 100 }, row, 6).dx).toBe(-3);
  });

  it('snaps a single edge while resizing', () => {
    expect(snapEdge(297, 'x', [target], 6)).toBe(300);
    expect(snapEdge(280, 'x', [target], 6)).toBe(280);
  });
});

describe('arranging', () => {
  const a = make('shape', { x: 0, y: 0, w: 100, h: 100 });
  const b = make('shape', { x: 150, y: 30, w: 50, h: 50 });
  const c = make('shape', { x: 400, y: 80, w: 100, h: 20 });
  const all = [a, b, c];
  const at = (els: ReturnType<typeof align>, id: string) => els.find((e) => e.id === id) ?? all.find((e) => e.id === id)!;

  it('aligns to the edges of the selection', () => {
    const left = align(all, 'left', lookupIn(all));
    expect(all.map((e) => at(left, e.id).x)).toEqual([0, 0, 0]);
    const bottom = align(all, 'bottom', lookupIn(all));
    expect(all.map((e) => at(bottom, e.id).y + at(bottom, e.id).h)).toEqual([100, 100, 100]);
  });

  it('distributes with equal gaps and leaves the outer two in place', () => {
    const [x, y, z] = all.map((e) => at(distribute(all, 'x', lookupIn(all)), e.id));
    expect(x!.x).toBe(0);
    expect(z!.x).toBe(400);
    expect(y!.x - (x!.x + x!.w)).toBeCloseTo(z!.x - (y!.x + y!.w));
  });

  it('treats a group as one block', () => {
    const g1 = make('shape', { x: 300, y: 0, w: 10, h: 10, groupId: 'g' });
    const g2 = make('shape', { x: 330, y: 0, w: 10, h: 10, groupId: 'g' });
    const moved = align([a, g1, g2], 'left', lookupIn([a, g1, g2]));
    expect(moved.map((e) => e.x)).toEqual([0, 30]);
  });

  it('changes the stacking order', () => {
    const [p, q, r] = [1, 2, 3].map((z) => make('shape', { z }));
    const stack = [p!, q!, r!];
    const order = (mode: Parameters<typeof reorder>[2], id: string) => {
      const changed = new Map(reorder(stack, new Set([id]), mode).map((e) => [e.id, e.z]));
      return stack.map((e) => ({ id: e.id, z: changed.get(e.id) ?? e.z })).sort((m, n) => m.z - n.z).map((e) => e.id);
    };
    expect(order('front', p!.id)).toEqual([q!.id, r!.id, p!.id]);
    expect(order('forward', p!.id)).toEqual([q!.id, p!.id, r!.id]);
    expect(order('back', r!.id)).toEqual([r!.id, p!.id, q!.id]);
    expect(order('backward', r!.id)).toEqual([p!.id, r!.id, q!.id]);
  });
});

describe('bounds', () => {
  it('follows rotation and connectors', () => {
    const el = make('shape', { x: 0, y: 0, w: 100, h: 50, rotation: 90 });
    expect(elementBounds(el, lookupIn([el])).h).toBeCloseTo(100);
    const line = make('connector', { kind: 'straight', from: { elementId: null, anchor: 'auto', x: 0, y: 0 }, to: { elementId: null, anchor: 'auto', x: 300, y: 200 } });
    const box = boundsOf([line], lookupIn([line]))!;
    expect(box.x + box.w).toBeGreaterThanOrEqual(300);
  });

  it('selects a connector only when the marquee touches the line', () => {
    const line = make('connector', { kind: 'straight', from: { elementId: null, anchor: 'auto', x: 0, y: 0 }, to: { elementId: null, anchor: 'auto', x: 300, y: 300 } });
    expect(touchesArea(line, { x: 140, y: 140, w: 20, h: 20 }, lookupIn([line]))).toBe(true);
    expect(touchesArea(line, { x: 250, y: 0, w: 40, h: 40 }, lookupIn([line]))).toBe(false);
  });
});
