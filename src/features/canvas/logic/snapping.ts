import type { Rect } from '@/types/model';

export type Guide =
  | { kind: 'line'; axis: 'x' | 'y'; at: number; from: number; to: number }
  | { kind: 'gap'; axis: 'x' | 'y'; from: number; to: number; at: number };

export interface SnapResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

interface Span {
  start: number;
  size: number;
  crossStart: number;
  crossSize: number;
}

const spanX = (r: Rect): Span => ({ start: r.x, size: r.w, crossStart: r.y, crossSize: r.h });
const spanY = (r: Rect): Span => ({ start: r.y, size: r.h, crossStart: r.x, crossSize: r.w });
const stops = (s: Span) => [s.start, s.start + s.size / 2, s.start + s.size];
const overlaps = (a: Span, b: Span) =>
  a.crossStart < b.crossStart + b.crossSize && b.crossStart < a.crossStart + a.crossSize;

interface AxisSnap {
  delta: number;
  guides: Guide[];
}

function alignmentGuides(axis: 'x' | 'y', moved: Span, targets: Span[]): Guide[] {
  const guides = new Map<number, Guide & { kind: 'line' }>();
  for (const at of stops(moved)) {
    for (const t of targets) {
      if (!stops(t).some((s) => Math.abs(s - at) < 0.01)) continue;
      const from = Math.min(moved.crossStart, t.crossStart);
      const to = Math.max(moved.crossStart + moved.crossSize, t.crossStart + t.crossSize);
      const key = Math.round(at * 100);
      const g = guides.get(key);
      if (g) {
        g.from = Math.min(g.from, from);
        g.to = Math.max(g.to, to);
      } else guides.set(key, { kind: 'line', axis, at, from, to });
    }
  }
  return [...guides.values()];
}

/** Equal spacing: matches an existing gap in the same row/column, or centres between two neighbours. */
function spacingSnap(axis: 'x' | 'y', moving: Span, targets: Span[], threshold: number): AxisSnap | null {
  const row = targets.filter((t) => overlaps(moving, t)).sort((a, b) => a.start - b.start);
  let best: AxisSnap | null = null;
  const consider = (start: number, gaps: [number, number][]) => {
    const delta = start - moving.start;
    if (Math.abs(delta) > threshold || (best && Math.abs(best.delta) <= Math.abs(delta))) return;
    const at = moving.crossStart + moving.crossSize / 2;
    best = { delta, guides: gaps.map(([from, to]) => ({ kind: 'gap', axis, from, to, at })) };
  };
  for (let i = 1; i < row.length; i++) {
    const a = row[i - 1]!;
    const b = row[i]!;
    const aEnd = a.start + a.size;
    const bEnd = b.start + b.size;
    const gap = b.start - aEnd;
    if (gap <= 0) continue;
    consider(bEnd + gap, [[aEnd, b.start], [bEnd, bEnd + gap]]);
    consider(a.start - gap - moving.size, [[a.start - gap, a.start], [aEnd, b.start]]);
    if (gap > moving.size) {
      const start = aEnd + (gap - moving.size) / 2;
      consider(start, [[aEnd, start], [start + moving.size, b.start]]);
    }
  }
  return best;
}

function snapAxis(axis: 'x' | 'y', moving: Span, targets: Span[], threshold: number): AxisSnap {
  let delta = 0;
  let best = threshold;
  let found = false;
  const own = stops(moving);
  for (const t of targets) {
    for (const s of stops(t)) {
      for (const o of own) {
        const d = s - o;
        if (Math.abs(d) < best) {
          best = Math.abs(d);
          delta = d;
          found = true;
        }
      }
    }
  }
  if (found) return { delta, guides: alignmentGuides(axis, { ...moving, start: moving.start + delta }, targets) };
  return spacingSnap(axis, moving, targets, threshold) ?? { delta: 0, guides: [] };
}

/** Snaps a moving box to nearby elements. `threshold` is in board units. */
export function snapMove(moving: Rect, targets: Rect[], threshold: number): SnapResult {
  const x = snapAxis('x', spanX(moving), targets.map(spanX), threshold);
  const y = snapAxis('y', spanY(moving), targets.map(spanY), threshold);
  // The second axis may shift the box, so guides are measured on the final position.
  const final = { ...moving, x: moving.x + x.delta, y: moving.y + y.delta };
  const lines = (r: AxisSnap, axis: 'x' | 'y') =>
    r.guides[0]?.kind === 'line'
      ? alignmentGuides(axis, axis === 'x' ? spanX(final) : spanY(final), targets.map(axis === 'x' ? spanX : spanY))
      : r.guides;
  return { dx: x.delta, dy: y.delta, guides: [...lines(x, 'x'), ...lines(y, 'y')] };
}

/** Snaps a single edge while resizing. Returns the corrected coordinate. */
export function snapEdge(value: number, axis: 'x' | 'y', targets: Rect[], threshold: number): number {
  let best = threshold;
  let result = value;
  for (const t of targets) {
    for (const s of stops(axis === 'x' ? spanX(t) : spanY(t))) {
      if (Math.abs(s - value) < best) {
        best = Math.abs(s - value);
        result = s;
      }
    }
  }
  return result;
}

export function edgeGuides(rect: Rect, targets: Rect[], axes: { x?: number; y?: number }): Guide[] {
  const guides: Guide[] = [];
  const pick = (axis: 'x' | 'y', at: number | undefined) => {
    if (at === undefined) return;
    const g = alignmentGuides(axis, axis === 'x' ? spanX(rect) : spanY(rect), targets.map(axis === 'x' ? spanX : spanY));
    guides.push(...g.filter((x) => x.kind === 'line' && Math.abs(x.at - at) < 0.01));
  };
  pick('x', axes.x);
  pick('y', axes.y);
  return guides;
}
