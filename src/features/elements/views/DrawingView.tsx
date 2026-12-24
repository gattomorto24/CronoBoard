import { cssColor } from '@/design-system/tokens';
import { strokePath } from '@/features/drawing/stroke';
import type { DrawingElement } from '@/types/model';

export function DrawingView({ el }: { el: DrawingElement }) {
  return (
    <svg
      className="pointer-events-none overflow-visible"
      width={el.w}
      height={el.h}
      viewBox={`0 0 ${el.naturalW} ${el.naturalH}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      {el.strokes.map((s, i) => (
        <path key={i} d={strokePath(s)} fill={cssColor(s.color)} opacity={s.opacity} style={{ pointerEvents: 'visiblePainted' }} />
      ))}
    </svg>
  );
}
