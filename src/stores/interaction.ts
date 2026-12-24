import { create } from 'zustand';
import type { Guide } from '@/features/canvas/logic/snapping';
import type { BoardElement, ConnectorElement, Id, Rect } from '@/types/model';

/**
 * Short-lived state of the gesture in progress. Moving 40 elements updates this
 * store on every frame while the document store, history and database stay untouched
 * until the pointer is released.
 */
interface InteractionState {
  /** Elements as they look mid-gesture. Shadows the document for rendering only. */
  preview: Readonly<Record<Id, BoardElement>>;
  mode: 'idle' | 'pan' | 'move' | 'resize' | 'rotate' | 'marquee' | 'create' | 'connect' | 'draw' | 'erase';
  guides: Guide[];
  marquee: Rect | null;
  /** Outline of the element being drawn out. */
  draft: Rect | null;
  draftConnector: ConnectorElement | null;
  /** Element a connector would attach to if released now. */
  connectTarget: Id | null;
  hoverId: Id | null;
  spaceDown: boolean;
}

const IDLE = {
  preview: {},
  mode: 'idle',
  guides: [],
  marquee: null,
  draft: null,
  draftConnector: null,
  connectTarget: null,
} satisfies Partial<InteractionState>;

export const useInteraction = create<InteractionState>(() => ({ ...IDLE, hoverId: null, spaceDown: false }));

export const resetInteraction = () => useInteraction.setState(IDLE);
