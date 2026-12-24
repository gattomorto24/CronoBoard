import { RotateCw } from 'lucide-react';
import { useMemo } from 'react';
import { rotatedBounds, unionRects } from '@/lib/geometry';
import { round } from '@/lib/math';
import { locksRatio } from '@/features/canvas/interactions/resize';
import type { Handle } from '@/features/canvas/logic/transform';
import { elementBounds } from '@/features/canvas/logic/bounds';
import { SIDES } from '@/features/connectors/route';
import { hasIntrinsicHeight } from '@/features/elements/defaults';
import { useRoute } from '@/features/elements/views/ConnectorView';
import { liveElement, useElement } from '@/hooks/useElement';
import { useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { useTools } from '@/stores/tools';
import { useViewport } from '@/stores/viewport';
import type { BoardElement, ConnectorElement, Id, Rect, Side } from '@/types/model';

const HANDLES: { dir: Handle; x: number; y: number }[] = [
  { dir: 'n', x: 0.5, y: 0 },
  { dir: 's', x: 0.5, y: 1 },
  { dir: 'w', x: 0, y: 0.5 },
  { dir: 'e', x: 1, y: 0.5 },
  { dir: 'nw', x: 0, y: 0 },
  { dir: 'ne', x: 1, y: 0 },
  { dir: 'se', x: 1, y: 1 },
  { dir: 'sw', x: 0, y: 1 },
];

const CURSORS = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];
const ANGLES: Record<Handle, number> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };
/** Resize cursor that keeps pointing the right way on rotated elements. */
const cursorFor = (dir: Handle, rotation: number) => CURSORS[Math.round((ANGLES[dir] + rotation) / 45) % 4]!;

function Box({ rect, rotation, handles, small }: { rect: Rect; rotation: number; handles: (dir: Handle) => boolean; small: boolean }) {
  return (
    <>
      <span className="sel-outline" />
      {HANDLES.filter((h) => handles(h.dir)).map(({ dir, x, y }) => {
        const edge = dir.length === 1;
        if (edge && small) return null;
        const pill = edge && (dir === 'e' || dir === 'w') && !handles('se');
        return (
          <span
            key={dir}
            className="sel-handle"
            data-handle
            data-kind="resize"
            data-dir={dir}
            data-edge={edge && !pill}
            data-pill={pill ? 'x' : undefined}
            style={{
              left: `${x * 100}%`,
              top: `${y * 100}%`,
              cursor: cursorFor(dir, rotation),
              // Edges are grabbable along their whole length.
              ...(edge && !pill
                ? dir === 'n' || dir === 's'
                  ? { width: Math.max(0, rect.w - 20), marginLeft: -Math.max(0, rect.w - 20) / 2, height: 12, marginTop: -6 }
                  : { height: Math.max(0, rect.h - 20), marginTop: -Math.max(0, rect.h - 20) / 2, width: 12, marginLeft: -6 }
                : {}),
            }}
          />
        );
      })}
    </>
  );
}

function RotateHandle({ rotation }: { rotation: number }) {
  return (
    <span
      className="pointer-events-auto absolute grid size-6 touch-none place-items-center rounded-full border border-line-strong bg-surface text-ink-2 shadow-[var(--shadow-1)] hover:text-ink pointer-coarse:size-9"
      data-handle
      data-kind="rotate"
      style={{ left: '50%', bottom: -54, transform: `translateX(-50%) rotate(${-rotation}deg)`, cursor: 'grab' }}
    >
      <RotateCw size={12} strokeWidth={2.2} aria-hidden />
    </span>
  );
}

const PORT_OFFSET = 20;

/** Dots around an element: drag one to start a connector. */
function Ports({ id }: { id: Id }) {
  const at: Record<Side, React.CSSProperties> = {
    top: { left: '50%', top: -PORT_OFFSET },
    right: { left: `calc(100% + ${PORT_OFFSET}px)`, top: '50%' },
    bottom: { left: '50%', top: `calc(100% + ${PORT_OFFSET - 2}px)` },
    left: { left: -PORT_OFFSET, top: '50%' },
  };
  return SIDES.map((side) => (
    <span key={side} className="port" data-handle data-kind="port" data-dir={side} data-element={id} style={at[side]} />
  ));
}

function ConnectorSelection({ el }: { el: ConnectorElement }) {
  const route = useRoute(el);
  const { x, y, zoom } = useViewport();
  const mode = useInteraction((s) => s.mode);
  return (
    <>
      <svg className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <path d={route.d} transform={`translate(${x} ${y}) scale(${zoom})`} fill="none" stroke="var(--accent)" strokeOpacity={0.35} strokeWidth={(el.strokeWidth * zoom + 5) / zoom} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!el.locked &&
        mode !== 'move' &&
        (['from', 'to'] as const).map((end) => {
          const p = end === 'from' ? route.start : route.end;
          return (
            <span
              key={end}
              className="sel-handle"
              data-handle
              data-kind="endpoint"
              data-dir={end}
              data-element={el.id}
              style={{ left: p.x * zoom + x, top: p.y * zoom + y, cursor: 'grab' }}
            />
          );
        })}
    </>
  );
}

function SingleSelection({ id }: { id: Id }) {
  const el = useElement(id);
  const editing = useEditor((s) => s.editingId === id);
  const mode = useInteraction((s) => s.mode);
  const { x, y, zoom } = useViewport();
  if (!el) return null;
  if (el.type === 'connector') return <ConnectorSelection el={el} />;
  const rect = { x: el.x * zoom + x, y: el.y * zoom + y, w: el.w * zoom, h: el.h * zoom };
  const idle = mode === 'idle';
  const intrinsic = hasIntrinsicHeight(el);
  const ratio = locksRatio(el);
  const allow = (dir: Handle) => (intrinsic ? dir === 'e' || dir === 'w' : ratio ? dir.length === 2 : true);
  const resizable = !el.locked && (idle || mode === 'resize');
  return (
    <div
      className="sel-box"
      style={{ width: rect.w, height: rect.h, transform: `translate(${rect.x}px, ${rect.y}px) rotate(${el.rotation}deg)` }}
    >
      {resizable ? (
        <Box rect={rect} rotation={el.rotation} handles={allow} small={Math.min(rect.w, rect.h) < 36} />
      ) : (
        <span className="sel-outline" style={el.locked ? { borderStyle: 'dashed' } : undefined} />
      )}
      {!el.locked && idle && !editing && (
        <>
          <RotateHandle rotation={el.rotation} />
          {el.type !== 'drawing' && Math.min(rect.w, rect.h) >= 44 && <Ports id={id} />}
        </>
      )}
      <Badge el={el} />
    </div>
  );
}

function Badge({ el }: { el: BoardElement }) {
  const mode = useInteraction((s) => s.mode);
  if (mode !== 'resize' && mode !== 'rotate') return null;
  const text = mode === 'rotate' ? `${round(el.rotation) % 360}°` : `${round(el.w)} × ${round(el.h)}`;
  return (
    <span className="size-badge" style={{ left: '50%', top: 'calc(100% + 10px)', transform: `translateX(-50%) rotate(${-el.rotation}deg)` }}>
      {text}
    </span>
  );
}

function MultiSelection({ ids }: { ids: Id[] }) {
  const elements = useEditor((s) => s.elements);
  const preview = useInteraction((s) => s.preview);
  const mode = useInteraction((s) => s.mode);
  const { x, y, zoom } = useViewport();
  const { boxes, bounds, locked } = useMemo(() => {
    const items = ids.flatMap((id) => preview[id] ?? elements[id] ?? []);
    const rects = items.map((el) => (el.type === 'connector' ? elementBounds(el, liveElement) : rotatedBounds(el, el.rotation)));
    return {
      boxes: items.flatMap((el) => (el.type === 'connector' ? [] : [el])),
      bounds: unionRects(rects),
      locked: items.some((el) => el.locked),
    };
  }, [ids, elements, preview]);
  if (!bounds) return null;
  const rect = { x: bounds.x * zoom + x, y: bounds.y * zoom + y, w: bounds.w * zoom, h: bounds.h * zoom };
  const idle = mode === 'idle';
  return (
    <>
      {boxes.length <= 200 &&
        boxes.map((el) => (
          <div
            key={el.id}
            className="sel-box"
            style={{ width: el.w * zoom, height: el.h * zoom, transform: `translate(${el.x * zoom + x}px, ${el.y * zoom + y}px) rotate(${el.rotation}deg)` }}
          >
            <span className="sel-outline" style={{ borderWidth: 1, opacity: 0.55 }} />
          </div>
        ))}
      <div className="sel-box" style={{ width: rect.w, height: rect.h, transform: `translate(${rect.x}px, ${rect.y}px)` }}>
        {!locked && (idle || mode === 'resize') ? (
          <Box rect={rect} rotation={0} handles={() => true} small={false} />
        ) : (
          <span className="sel-outline" />
        )}
        {!locked && idle && <RotateHandle rotation={0} />}
        {mode === 'resize' && (
          <span className="size-badge" style={{ left: '50%', top: 'calc(100% + 10px)', transform: 'translateX(-50%)' }}>
            {round(bounds.w)} × {round(bounds.h)}
          </span>
        )}
      </div>
    </>
  );
}

export function SelectionOverlay() {
  const selection = useEditor((s) => s.selection);
  const cropping = useEditor((s) => s.croppingId);
  const mode = useInteraction((s) => s.mode);
  const drawing = useTools((s) => s.tool === 'pen');
  if (!selection.length || cropping || mode === 'marquee' || drawing) {
    return mode === 'marquee' && selection.length ? <MultiOutline ids={selection} /> : null;
  }
  return selection.length === 1 ? <SingleSelection id={selection[0]!} /> : <MultiSelection ids={selection} />;
}

/** During a marquee only outlines are shown, no handles. */
function MultiOutline({ ids }: { ids: Id[] }) {
  const elements = useEditor((s) => s.elements);
  const { x, y, zoom } = useViewport();
  return ids.slice(0, 300).flatMap((id) => {
    const el = elements[id];
    if (!el) return [];
    if (el.type === 'connector') return [<ConnectorSelection key={id} el={el} />];
    return [
      <div key={id} className="sel-box" style={{ width: el.w * zoom, height: el.h * zoom, transform: `translate(${el.x * zoom + x}px, ${el.y * zoom + y}px) rotate(${el.rotation}deg)` }}>
        <span className="sel-outline" />
      </div>,
    ];
  });
}
