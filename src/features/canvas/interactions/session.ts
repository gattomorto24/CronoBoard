/** One pointer gesture, from press to release. */
export interface Session {
  move: (e: PointerEvent) => void;
  end: (e: PointerEvent) => void;
  /** Called when the gesture is interrupted: a second finger, Escape, a lost pointer. */
  cancel: () => void;
  /** Receive every event immediately instead of once per frame. */
  immediate?: boolean;
}

export const DRAG_THRESHOLD = 4;
