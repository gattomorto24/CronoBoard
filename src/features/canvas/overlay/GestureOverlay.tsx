import { useElement } from '@/hooks/useElement';
import { useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { useTools } from '@/stores/tools';
import { useViewport } from '@/stores/viewport';
import type { Rect } from '@/types/model';
import type { Guide } from '../logic/snapping';

const useScreen = () => {
  const { x, y, zoom } = useViewport();
  return {
    zoom,
    x: (v: number) => v * zoom + x,
    y: (v: number) => v * zoom + y,
    rect: (r: Rect): React.CSSProperties => ({ left: r.x * zoom + x, top: r.y * zoom + y, width: r.w * zoom, height: r.h * zoom }),
  };
};

function GuideLines({ guides }: { guides: Guide[] }) {
  const s = useScreen();
  return (
    <svg className="absolute inset-0 size-full" aria-hidden>
      {guides.map((g, i) => {
        if (g.kind === 'line') {
          return g.axis === 'x' ? (
            <line key={i} x1={s.x(g.at)} x2={s.x(g.at)} y1={s.y(g.from)} y2={s.y(g.to)} stroke="var(--danger)" />
          ) : (
            <line key={i} y1={s.y(g.at)} y2={s.y(g.at)} x1={s.x(g.from)} x2={s.x(g.to)} stroke="var(--danger)" />
          );
        }
        const horizontal = g.axis === 'x';
        const a = horizontal ? s.x(g.from) : s.y(g.from);
        const b = horizontal ? s.x(g.to) : s.y(g.to);
        const at = horizontal ? s.y(g.at) : s.x(g.at);
        const d = horizontal
          ? `M${a} ${at}H${b}M${a} ${at - 4}V${at + 4}M${b} ${at - 4}V${at + 4}`
          : `M${at} ${a}V${b}M${at - 4} ${a}H${at + 4}M${at - 4} ${b}H${at + 4}`;
        return <path key={i} d={d} stroke="var(--danger)" fill="none" />;
      })}
    </svg>
  );
}

function ConnectTarget({ id }: { id: string }) {
  const el = useElement(id);
  const s = useScreen();
  if (!el) return null;
  const r = s.rect(el);
  return (
    <div
      className="absolute rounded-control border-2 border-accent bg-accent-soft"
      style={{ ...r, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined }}
    />
  );
}

export function GestureOverlay() {
  const { marquee, draft, guides, connectTarget, hoverId, mode } = useInteraction();
  const tool = useTools((s) => s.tool);
  const hoverSelected = useEditor((s) => (hoverId ? s.selection.includes(hoverId) : false));
  const s = useScreen();
  const connecting = tool === 'connector' || tool === 'arrow';
  return (
    <>
      {guides.length > 0 && <GuideLines guides={guides} />}
      {marquee && <div className="absolute rounded-[3px] border border-accent bg-accent-soft" style={s.rect(marquee)} />}
      {draft && <div className="absolute rounded-control border-[1.5px] border-dashed border-accent bg-accent-soft" style={s.rect(draft)} />}
      {connectTarget && <ConnectTarget id={connectTarget} />}
      {hoverId && mode === 'idle' && !hoverSelected && (tool === 'select' || connecting) && <Hover id={hoverId} strong={connecting} />}
    </>
  );
}

function Hover({ id, strong }: { id: string; strong: boolean }) {
  const el = useElement(id);
  const s = useScreen();
  if (!el || el.type === 'connector') return null;
  return (
    <div
      className="absolute rounded-[3px] border-[1.5px] border-accent"
      style={{ ...s.rect(el), opacity: strong ? 0.9 : 0.45, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined }}
    />
  );
}
