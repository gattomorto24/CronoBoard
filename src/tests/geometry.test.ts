import { describe, expect, it } from 'vitest';
import { boundsOfPoints, containsRect, corners, distanceToSegment, inflate, intersects, polylineIntersectsRect, rectFromPoints, rotatedBounds, rotatedIntersectsRect, rotatePoint, unionRects } from '@/lib/geometry';
import { normalizeAngle, snap } from '@/lib/math';

const box = { x: 0, y: 0, w: 100, h: 50 };

describe('geometry', () => {
  it('rotates clockwise around a point', () => {
    const p = rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(10);
  });

  it('builds a rectangle from any two corners', () => {
    expect(rectFromPoints({ x: 10, y: 20 }, { x: -5, y: 4 })).toEqual({ x: -5, y: 4, w: 15, h: 16 });
  });

  it('measures points and unions, and says so when there is nothing', () => {
    expect(boundsOfPoints([{ x: 1, y: 2 }, { x: 5, y: -2 }])).toEqual({ x: 1, y: -2, w: 4, h: 4 });
    expect(unionRects([box, { x: 200, y: 10, w: 10, h: 100 }])).toEqual({ x: 0, y: 0, w: 210, h: 110 });
    expect(boundsOfPoints([])).toBeNull();
    expect(unionRects([])).toBeNull();
  });

  it('gives the box around a rotated rectangle', () => {
    const r = rotatedBounds(box, 90);
    expect(r.x).toBeCloseTo(25);
    expect(r.y).toBeCloseTo(-25);
    expect(r.w).toBeCloseTo(50);
    expect(r.h).toBeCloseTo(100);
    expect(rotatedBounds(box, 0)).toEqual(box);
  });

  it('keeps the four corners in order', () => {
    expect(corners(box)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]);
  });

  it('detects overlap, containment and distance', () => {
    expect(intersects(box, { x: 99, y: 49, w: 10, h: 10 })).toBe(true);
    expect(intersects(box, { x: 101, y: 0, w: 10, h: 10 })).toBe(false);
    expect(containsRect(inflate(box, 1), box)).toBe(true);
    expect(containsRect(box, inflate(box, 1))).toBe(false);
    expect(distanceToSegment({ x: 50, y: 30 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(30);
    expect(distanceToSegment({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(5);
  });

  it('hits a line only where it really passes', () => {
    const diagonal = [{ x: 0, y: 0 }, { x: 100, y: 100 }];
    expect(polylineIntersectsRect(diagonal, { x: 40, y: 40, w: 10, h: 10 })).toBe(true);
    expect(polylineIntersectsRect(diagonal, { x: 70, y: 0, w: 20, h: 20 })).toBe(false);
  });

  it('ignores the empty corners of a rotated element', () => {
    const square = { x: 0, y: 0, w: 100, h: 100 };
    const corner = { x: -18, y: -18, w: 12, h: 12 };
    expect(intersects(rotatedBounds(square, 45), corner)).toBe(true);
    expect(rotatedIntersectsRect(square, 45, corner)).toBe(false);
    expect(rotatedIntersectsRect(square, 45, { x: 45, y: -18, w: 10, h: 10 })).toBe(true);
  });

  it('normalises angles and snaps to a grid', () => {
    expect(normalizeAngle(270)).toBe(-90);
    expect(normalizeAngle(360)).toBe(0);
    expect(snap(37, 24)).toBe(48);
  });
});
