import {
  Circle,
  Code2,
  CornerDownRight,
  Diamond,
  Ellipsis,
  Eraser,
  FileUp,
  Hand,
  Hexagon,
  Highlighter,
  ImagePlus,
  Keyboard,
  ListChecks,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  PenLine,
  Pin,
  Shapes,
  Spline,
  Square,
  SquareRoundCorner,
  StickyNote,
  Table2,
  Triangle,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SwatchButton, ColorPicker } from '@/components/ui/ColorPicker';
import { Slider } from '@/components/ui/controls';
import { Menu, type MenuEntry } from '@/components/ui/Menu';
import { Popover } from '@/components/ui/Popover';
import { Tooltip } from '@/components/ui/Tooltip';
import { cssColor, SOLID_SWATCHES, STICKY_COLORS } from '@/design-system/tokens';
import { command } from '@/features/commands/registry';
import { t } from '@/lib/i18n';
import { setBrush, setTool, useTools, type DrawMode, type Tool } from '@/stores/tools';
import { openDialog } from '@/stores/ui';
import type { ConnectorKind, ShapeKind } from '@/types/model';

interface ToolItem {
  id: Tool | 'image' | 'file';
  label: string;
  icon: LucideIcon;
  shortcut?: string;
}

const PRIMARY: ToolItem[] = [
  { id: 'select', label: 'Select', icon: MousePointer2, shortcut: 'V' },
  { id: 'hand', label: 'Hand', icon: Hand, shortcut: 'H' },
];
const CONTENT: ToolItem[] = [
  { id: 'text', label: 'Text', icon: Type, shortcut: 'T' },
  { id: 'sticky', label: 'Sticky note', icon: StickyNote, shortcut: 'N' },
  { id: 'shape', label: 'Shape', icon: Shapes, shortcut: 'R' },
  { id: 'pen', label: 'Pen', icon: PenLine, shortcut: 'P' },
  { id: 'connector', label: 'Connector', icon: Spline, shortcut: 'C' },
];
const OBJECTS: ToolItem[] = [
  { id: 'image', label: 'Image', icon: ImagePlus, shortcut: 'I' },
  { id: 'file', label: 'File or PDF', icon: FileUp, shortcut: 'F' },
  { id: 'checklist', label: 'Checklist', icon: ListChecks, shortcut: 'K' },
  { id: 'table', label: 'Table', icon: Table2, shortcut: 'B' },
];

const activate = (id: ToolItem['id']) => {
  if (id === 'image') command('insert.image').run();
  else if (id === 'file') command('insert.file').run();
  else setTool(id);
};

function ToolButton({ item, className = '' }: { item: ToolItem; className?: string }) {
  const tool = useTools((s) => s.tool);
  // Lines and arrows live in the connector family.
  const active = tool === item.id || (item.id === 'connector' && (tool === 'line' || tool === 'arrow'));
  const { icon: Icon } = item;
  return (
    <Tooltip label={t(item.label)} shortcut={item.shortcut} side="top">
      <button
        type="button"
        className={`icon-btn ${className}`}
        style={{ '--size': 'var(--tool)', borderRadius: 11 } as React.CSSProperties}
        aria-label={t(item.label)}
        aria-pressed={active}
        data-active={active}
        onClick={() => activate(item.id)}
      >
        <Icon size={19} strokeWidth={1.7} aria-hidden />
      </button>
    </Tooltip>
  );
}

const SHAPES: { kind: ShapeKind; label: string; icon: LucideIcon; className?: string }[] = [
  { kind: 'rounded', label: 'Rounded rectangle', icon: SquareRoundCorner },
  { kind: 'rectangle', label: 'Rectangle', icon: Square },
  { kind: 'circle', label: 'Circle', icon: Circle },
  { kind: 'ellipse', label: 'Ellipse', icon: Circle, className: 'scale-y-70' },
  { kind: 'triangle', label: 'Triangle', icon: Triangle },
  { kind: 'diamond', label: 'Diamond', icon: Diamond },
  { kind: 'hexagon', label: 'Hexagon', icon: Hexagon },
];
const CONNECTORS: { kind: ConnectorKind; label: string; icon: LucideIcon }[] = [
  { kind: 'curved', label: 'Curved', icon: Spline },
  { kind: 'elbow', label: 'Elbow', icon: CornerDownRight },
  { kind: 'straight', label: 'Straight', icon: Minus },
];
const BRUSHES: { mode: DrawMode; label: string; icon: LucideIcon; shortcut?: string }[] = [
  { mode: 'pen', label: 'Pen', icon: PenLine, shortcut: 'P' },
  { mode: 'pencil', label: 'Pencil', icon: Pencil },
  { mode: 'highlighter', label: 'Highlighter', icon: Highlighter, shortcut: 'M' },
  { mode: 'eraser', label: 'Eraser', icon: Eraser, shortcut: 'E' },
];

function Option({ label, icon: Icon, active, onClick, className = '', shortcut }: { label: string; icon: LucideIcon; active: boolean; onClick: () => void; className?: string | undefined; shortcut?: string | undefined }) {
  return (
    <Tooltip label={t(label)} side="top" shortcut={shortcut}>
      <button type="button" className="icon-btn" aria-label={t(label)} aria-pressed={active} data-active={active} onClick={onClick}>
        <Icon size={17} strokeWidth={1.8} className={className} aria-hidden />
      </button>
    </Tooltip>
  );
}

const Divider = () => <span className="mx-1 h-6 w-px shrink-0 bg-[var(--material-line)]" aria-hidden />;

function BrushOptions() {
  const mode = useTools((s) => s.drawMode);
  const brushes = useTools((s) => s.brushes);
  const brush = mode === 'eraser' ? null : brushes[mode];
  const max = mode === 'highlighter' ? 48 : 24;
  return (
    <>
      {BRUSHES.map((b) => (
        <Option key={b.mode} label={b.label} icon={b.icon} shortcut={b.shortcut} active={mode === b.mode} onClick={() => useTools.setState({ drawMode: b.mode })} />
      ))}
      {brush && mode !== 'eraser' && (
        <>
          <Divider />
          <div className="flex items-center gap-2 px-1 max-sm:hidden">
            {SOLID_SWATCHES.filter((s) => ['ink', 'red', 'orange', 'yellow', 'green', 'blue', 'pink'].includes(s.value)).map((s) => (
              <SwatchButton key={s.value} size={20} swatch={s} selected={brush.color === s.value} onSelect={() => setBrush(mode, { color: s.value })} />
            ))}
          </div>
          <Popover
            label={t('Brush settings')}
            side="top"
            trigger={
              <button type="button" className="icon-btn" aria-label={t('Brush settings')}>
                <span className="grid size-6 place-items-center rounded-full border border-line-strong">
                  <span
                    className="rounded-full"
                    style={{ width: 4 + (brush.size / max) * 14, height: 4 + (brush.size / max) * 14, background: cssColor(brush.color), opacity: brush.opacity }}
                  />
                </span>
              </button>
            }
          >
            <div className="flex w-[228px] flex-col gap-3">
              <ColorPicker value={brush.color} swatches={[SOLID_SWATCHES]} onChange={(color) => color && setBrush(mode, { color })} />
              <label className="grid grid-cols-[64px_1fr_32px] items-center gap-2 text-label text-ink-2">
                {t('Size')}
                <Slider label={t('Size')} min={1} max={max} value={brush.size} onChange={(size) => setBrush(mode, { size })} />
                <span className="tnum text-right text-ink">{brush.size}</span>
              </label>
              <label className="grid grid-cols-[64px_1fr_32px] items-center gap-2 text-label text-ink-2">
                {t('Opacity')}
                <Slider label={t('Opacity')} min={10} max={100} value={brush.opacity * 100} onChange={(v) => setBrush(mode, { opacity: v / 100 })} />
                <span className="tnum text-right text-ink">{Math.round(brush.opacity * 100)}</span>
              </label>
            </div>
          </Popover>
        </>
      )}
    </>
  );
}

/** Second row above the toolbar: settings for whatever tool is active. */
function ToolOptions() {
  const tool = useTools((s) => s.tool);
  const shape = useTools((s) => s.shape);
  const connector = useTools((s) => s.connector);
  const color = useTools((s) => s.stickyColor);
  let content: React.ReactNode = null;
  let label = '';
  if (tool === 'pen') {
    label = t('Drawing');
    content = <BrushOptions />;
  } else if (tool === 'shape') {
    label = t('Shape');
    content = SHAPES.map((s) => (
      <Option key={s.kind} label={s.label} icon={s.icon} className={s.className} active={shape === s.kind} onClick={() => useTools.setState({ shape: s.kind })} />
    ));
  } else if (tool === 'connector' || tool === 'line' || tool === 'arrow') {
    label = t('Connector');
    content = (
      <>
        {CONNECTORS.map((c) => (
          <Option key={c.kind} label={c.label} icon={c.icon} active={tool === 'connector' && connector === c.kind} onClick={() => setTool('connector', { connector: c.kind })} />
        ))}
        <Divider />
        <Option label="Arrow" icon={MoveUpRight} shortcut="A" active={tool === 'arrow'} onClick={() => setTool('arrow')} />
        <Option label="Line" icon={Minus} shortcut="L" className="-rotate-45" active={tool === 'line'} onClick={() => setTool('line')} />
      </>
    );
  } else if (tool === 'sticky') {
    label = t('Sticky note');
    content = (
      <div className="flex items-center gap-2.5 px-2 py-1">
        {STICKY_COLORS.map((c) => (
          <SwatchButton key={c.value} size={22} swatch={c} selected={color === c.value} onSelect={() => useTools.setState({ stickyColor: c.value })} />
        ))}
      </div>
    );
  }
  const key = tool === 'line' || tool === 'arrow' ? 'connector' : tool;
  return (
    <AnimatePresence mode="wait" initial={false}>
      {content && (
        <motion.div
          key={key}
          role="toolbar"
          aria-label={label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4, transition: { duration: 0.08 } }}
          transition={{ duration: 0.16, ease: [0.22, 0.8, 0.3, 1] }}
          className="material flex max-w-full items-center gap-0.5 rounded-[14px] p-1"
        >
          {content}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toolbar() {
  const tool = useTools((s) => s.tool);
  const keep = useTools((s) => s.sticky);
  const more = (): MenuEntry[] => {
    const item = (i: ToolItem): MenuEntry => ({ label: t(i.label), icon: i.icon, shortcut: i.shortcut, onSelect: () => activate(i.id) });
    const compact = window.innerWidth < 640;
    return [
      ...(compact ? [...OBJECTS, CONTENT[4]!, PRIMARY[1]!].map(item) : []),
      { label: t('Code block'), icon: Code2, onSelect: () => setTool('code') },
      { label: t('Arrow'), icon: MoveUpRight, shortcut: 'A', onSelect: () => setTool('arrow') },
      { label: t('Line'), icon: Minus, shortcut: 'L', onSelect: () => setTool('line') },
      { type: 'separator' },
      { label: t('Keep tool active'), icon: Pin, checked: keep, onSelect: () => useTools.setState({ sticky: !keep }) },
      { label: t('Keyboard shortcuts'), icon: Keyboard, shortcut: '?', onSelect: () => openDialog({ kind: 'shortcuts' }) },
    ];
  };
  return (
    <div
      data-overlay-ui
      className="pointer-events-none absolute inset-x-0 bottom-[calc(14px+env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-2 px-2 [--tool:38px] pointer-coarse:[--tool:44px]"
    >
      <div className="pointer-events-auto flex max-w-full justify-center">
        <ToolOptions />
      </div>
      <div className="material pointer-events-auto flex items-center gap-0.5 rounded-bar p-1.5" role="toolbar" aria-label={t('Tools')}>
        {PRIMARY.map((i) => (
          <ToolButton key={i.id} item={i} className={i.id === 'hand' ? 'max-sm:hidden' : ''} />
        ))}
        <Divider />
        {CONTENT.map((i) => (
          <ToolButton key={i.id} item={i} className={i.id === 'connector' ? 'max-sm:hidden' : ''} />
        ))}
        <span className="contents max-sm:hidden">
          <Divider />
          {OBJECTS.map((i) => (
            <ToolButton key={i.id} item={i} className="max-sm:hidden" />
          ))}
        </span>
        <Divider />
        <Menu
          side="top"
          align="end"
          items={more}
          trigger={
            <button
              type="button"
              className="icon-btn"
              style={{ '--size': 'var(--tool)', borderRadius: 11 } as React.CSSProperties}
              aria-label={t('More tools')}
              data-active={tool === 'code'}
            >
              <Ellipsis size={19} strokeWidth={1.7} aria-hidden />
            </button>
          }
        />
      </div>
    </div>
  );
}
