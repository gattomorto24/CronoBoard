import { containsPoint, distance, inflate, rotatePoint, center } from '@/lib/geometry';
import { createElement, freeEndpoint } from '@/features/elements/defaults';
import { SIDES, sidePoint } from '@/features/connectors/route';
import { change, lookup, nextZ, update, useEditor } from '@/stores/editor';
import { resetInteraction, useInteraction } from '@/stores/interaction';
import { setTool, useTools } from '@/stores/tools';
import { toBoard, useViewport } from '@/stores/viewport';
import type { BoardElement, ConnectorElement, Endpoint, Id, Point, Side } from '@/types/model';
import type { Session } from './session';

/** Topmost element a connector can hold on to at this point. */
export function connectableAt(p: Point, exclude: Id | null = null): BoardElement | null {
  const { elements, order } = useEditor.getState();
  const reach = 10 / useViewport.getState().zoom;
  for (let i = order.length - 1; i >= 0; i--) {
    const el = elements[order[i]!]!;
    if (el.id === exclude || el.type === 'connector' || el.type === 'drawing') continue;
    if (containsPoint(inflate(el, reach), rotatePoint(p, center(el), -el.rotation))) return el;
  }
  return null;
}

/** Dropping near the middle of a side pins the connector there; anywhere else it stays flexible. */
export function endpointAt(p: Point, exclude: Id | null = null): Endpoint {
  const target = connectableAt(p, exclude);
  if (!target) return freeEndpoint(p);
  const reach = Math.min(18 / useViewport.getState().zoom, target.w / 4, target.h / 4);
  const side = SIDES.find((s) => distance(sidePoint(target, s), p) < reach);
  return { elementId: target.id, anchor: side ?? 'auto', x: p.x, y: p.y };
}

function template(from: Endpoint, to: Endpoint): ConnectorElement {
  const { tool, connector } = useTools.getState();
  const boardId = useEditor.getState().board!.id;
  const plain = tool === 'line' || tool === 'arrow';
  return createElement('connector', boardId, {
    kind: plain ? 'straight' : connector,
    endHead: tool === 'line' ? 'none' : 'arrow',
    ...(plain ? { stroke: 'ink' } : {}),
    from,
    to,
    z: nextZ(),
  });
}

const settle = (c: ConnectorElement): ConnectorElement => {
  // Remember where attached ends are, in case their element is removed later.
  const at = (e: Endpoint): Endpoint => {
    const el = e.elementId ? lookup(e.elementId) : null;
    return el ? { ...e, ...center(el) } : e;
  };
  return { ...c, from: at(c.from), to: at(c.to) };
};

export function connectSession(e: PointerEvent, source?: { id: Id; side: Side }): Session {
  const origin = toBoard(e.clientX, e.clientY);
  // Plain lines are drawings, not relationships, so they never attach on their own.
  const attach = useTools.getState().tool !== 'line';
  const from: Endpoint = source
    ? { elementId: source.id, anchor: source.side, ...origin }
    : attach
      ? endpointAt(origin)
      : freeEndpoint(origin);
  let draft = template(from, freeEndpoint(origin));
  const target = (ev: PointerEvent): Endpoint => {
    const p = toBoard(ev.clientX, ev.clientY);
    if (ev.shiftKey) {
      const angle = (Math.round((Math.atan2(p.y - origin.y, p.x - origin.x) * 12) / Math.PI) * Math.PI) / 12;
      const d = distance(origin, p);
      p.x = origin.x + Math.cos(angle) * d;
      p.y = origin.y + Math.sin(angle) * d;
    }
    return attach ? endpointAt(p, from.elementId) : freeEndpoint(p);
  };
  return {
    move(ev) {
      const to = target(ev);
      draft = { ...draft, to };
      useInteraction.setState({ mode: 'connect', draftConnector: draft, connectTarget: to.elementId });
    },
    end(ev) {
      const to = target(ev);
      resetInteraction();
      const long = Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 12;
      if (!long && !to.elementId) return;
      const connector = settle({ ...draft, to });
      change([connector], { select: [connector.id] });
      if (!useTools.getState().sticky) setTool('select');
    },
    cancel: resetInteraction,
  };
}

/** Drags one end of an existing connector. */
export function endpointSession(id: Id, end: 'from' | 'to'): Session {
  const original = lookup(id) as ConnectorElement;
  const other = original[end === 'from' ? 'to' : 'from'].elementId;
  let next: ConnectorElement | null = null;
  return {
    move(ev) {
      const point = endpointAt(toBoard(ev.clientX, ev.clientY), other);
      next = { ...original, [end]: point };
      useInteraction.setState({ mode: 'connect', preview: { [id]: next }, connectTarget: point.elementId });
    },
    end() {
      resetInteraction();
      if (next) update<ConnectorElement>(id, settle(next));
    },
    cancel: resetInteraction,
  };
}
