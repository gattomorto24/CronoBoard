import { useEffect, useLayoutEffect, useRef } from 'react';
import { ContextMenuArea } from '@/components/ui/Menu';
import { contextMenu } from '@/features/commands/menus';
import { ElementView } from '@/features/elements/ElementView';
import { ConnectorView } from '@/features/elements/views/ConnectorView';
import { t } from '@/lib/i18n';
import { addFiles } from '@/services/importFiles';
import { useEditor } from '@/stores/editor';
import { useInteraction } from '@/stores/interaction';
import { useTools } from '@/stores/tools';
import { toBoard, useViewport } from '@/stores/viewport';
import { Grid } from './Grid';
import { InkLayer } from './InkLayer';
import { CropOverlay } from './overlay/CropOverlay';
import { GestureOverlay } from './overlay/GestureOverlay';
import { Ghosts } from './overlay/Ghosts';
import { SelectionOverlay } from './overlay/SelectionOverlay';
import { useCanvasPointer } from './useCanvasPointer';
import { useVisibleIds } from './useVisibleIds';

function World() {
  const ref = useRef<HTMLDivElement>(null);
  const ids = useVisibleIds();
  const draft = useInteraction((s) => s.draftConnector);
  useLayoutEffect(() => {
    const paint = () => {
      const node = ref.current;
      if (!node) return;
      const { x, y, zoom, moving } = useViewport.getState();
      node.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
      node.dataset['moving'] = String(moving);
    };
    paint();
    return useViewport.subscribe(paint);
  }, []);
  return (
    <div ref={ref} className="board-world">
      {ids.map((id) => (
        <ElementView key={id} id={id} />
      ))}
      {draft && (
        <div className="el pointer-events-none">
          <ConnectorView el={draft} />
        </div>
      )}
    </div>
  );
}

function useCursor(): string | undefined {
  const tool = useTools((s) => s.tool);
  const mode = useInteraction((s) => s.mode);
  const space = useInteraction((s) => s.spaceDown);
  if (mode === 'pan') return 'grabbing';
  if (space || tool === 'hand') return 'grab';
  if (tool === 'select') return undefined;
  if (tool === 'pen') return 'none';
  if (tool === 'text') return 'text';
  return 'crosshair';
}

export function BoardCanvas() {
  const root = useRef<HTMLDivElement>(null);
  const cursor = useCursor();
  const pen = useTools((s) => s.tool === 'pen');
  const count = useEditor((s) => s.order.length);
  useCanvasPointer(root);

  useLayoutEffect(() => {
    const node = root.current!;
    const measure = () => {
      const r = node.getBoundingClientRect();
      useViewport.setState({ width: r.width, height: r.height, left: r.left, top: r.top });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('scroll', measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', measure, true);
    };
  }, []);

  useEffect(() => root.current?.focus({ preventScroll: true }), []);

  return (
    <ContextMenuArea items={contextMenu}>
      <div
        ref={root}
        className="board-canvas"
        data-cursor={cursor}
        tabIndex={0}
        role="application"
        aria-roledescription={t('Infinite canvas')}
        aria-label={t('Board canvas, {n} elements. Press Tab to move between elements, Enter to edit.', { n: count })}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          void addFiles([...e.dataTransfer.files], toBoard(e.clientX, e.clientY));
        }}
      >
        <Grid />
        <World />
        {pen && <InkLayer />}
        <Ghosts />
        <div className="overlay">
          <GestureOverlay />
          <SelectionOverlay />
        </div>
        <CropOverlay />
      </div>
    </ContextMenuArea>
  );
}
