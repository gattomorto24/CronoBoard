import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDownToLine,
  ArrowUpToLine,
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  BringToFront,
  Columns3,
  CopyPlus,
  Crop,
  Download,
  Grid3x3,
  Grip,
  Group,
  History,
  ImageUp,
  LayoutTemplate,
  Lock,
  LockOpen,
  Rows3,
  SendToBack,
  Square,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
  Trash2,
  Ungroup,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useDragControls, motion, AnimatePresence } from 'motion/react';
import { Button, IconButton } from '@/components/ui/Button';
import { ColorField, SwatchButton } from '@/components/ui/ColorPicker';
import { NumberField, Select, Slider } from '@/components/ui/controls';
import { Segmented } from '@/components/ui/Segmented';
import { BOARD_COLORS, FONT_STACKS, SOFT_SWATCHES, SOLID_SWATCHES, STICKY_COLORS } from '@/design-system/tokens';
import { elementBounds } from '@/features/canvas/logic/bounds';
import { applyBox, translate } from '@/features/canvas/logic/transform';
import { command, isEnabled } from '@/features/commands/registry';
import { hasIntrinsicHeight, isPdf, minSize } from '@/features/elements/defaults';
import { elementName } from '@/features/elements/describe';
import { downloadAsset } from '@/features/elements/fileActions';
import { useTableFocus } from '@/features/elements/tableFocus';
import { insertColumn, insertRow, patchCell, removeColumn, removeRow } from '@/features/elements/tableOps';
import { useMinimap } from '@/features/editor/useMinimap';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { pickFiles } from '@/lib/download';
import { t, tn } from '@/lib/i18n';
import { normalizeAngle } from '@/lib/math';
import { LANGUAGES } from '@/services/highlight';
import { putAsset } from '@/storage/assets';
import { db } from '@/storage/db';
import { lookup, patchBoard, seal, update, useEditor } from '@/stores/editor';
import { openDialog, toast, useUi } from '@/stores/ui';
import { MINIMAP } from '@/stores/viewport';
import type {
  BoardElement,
  CanvasConfig,
  ChecklistElement,
  CodeElement,
  ConnectorElement,
  DrawingElement,
  ElementOf,
  ElementType,
  FileElement,
  ImageElement,
  ShapeElement,
  StickyElement,
  TableElement,
  TextStyle,
} from '@/types/model';
import { Pair, Row, Section, Toggle } from './parts';

/** Shared value of a property, or `null` when the selection disagrees. */
function common<T extends BoardElement, V>(items: T[], pick: (el: T) => V): V | null {
  const first = pick(items[0]!);
  return items.every((el) => pick(el) === first) ? first : null;
}

const set = <T extends BoardElement>(items: T[], change: (el: T) => T, key: string) =>
  update<T>(items.map((el) => el.id), change, { mergeKey: `inspect:${key}:${items.map((el) => el.id).join()}` });

/* ───────────── Transform ───────────── */

function TransformSection({ items }: { items: BoardElement[] }) {
  const single = items.length === 1 ? items[0]! : null;
  if (!single || single.type === 'connector') return null;
  const el = single;
  const commit = (next: BoardElement) => set([el], () => next, 'transform');
  const ratio = (el.type === 'image' && el.lockRatio) || (el.type === 'shape' && el.shape === 'circle') || el.type === 'drawing';
  const min = minSize(el);
  const resize = (w: number, h: number) => commit(applyBox(el, { x: el.x, y: el.y, w: Math.max(min.w, w), h: Math.max(min.h, h) }));
  return (
    <Section title={t('Transform')}>
      <Pair>
        <NumberField label="X" prefix="X" value={el.x} disabled={el.locked} onChange={(x) => commit(translate(el, x - el.x, 0))} onCommit={seal} />
        <NumberField label="Y" prefix="Y" value={el.y} disabled={el.locked} onChange={(y) => commit(translate(el, 0, y - el.y))} onCommit={seal} />
        <NumberField label={t('Width')} prefix="W" min={min.w} value={el.w} disabled={el.locked} onChange={(w) => resize(w, ratio ? (w * el.h) / el.w : el.h)} onCommit={seal} />
        <NumberField
          label={t('Height')}
          prefix="H"
          min={min.h}
          value={el.h}
          disabled={el.locked || hasIntrinsicHeight(el)}
          onChange={(h) => resize(ratio ? (h * el.w) / el.h : el.w, h)}
          onCommit={seal}
        />
        <NumberField
          label={t('Rotation')}
          prefix="∠"
          suffix="°"
          value={normalizeAngle(el.rotation)}
          min={-360}
          max={360}
          disabled={el.locked}
          onChange={(r) => commit({ ...el, rotation: ((r % 360) + 360) % 360 })}
          onCommit={seal}
        />
      </Pair>
    </Section>
  );
}

function OpacityRow({ items }: { items: BoardElement[] }) {
  const value = common(items, (el) => el.opacity);
  return (
    <Row label={t('Opacity')}>
      <div className="grid grid-cols-[1fr_58px] items-center gap-2.5">
        <Slider
          label={t('Opacity')}
          min={5}
          max={100}
          value={(value ?? 1) * 100}
          onChange={(v) => set(items, (el) => ({ ...el, opacity: v / 100 }), 'opacity')}
          onCommit={seal}
        />
        <NumberField label={t('Opacity')} suffix="%" min={5} max={100} value={value === null ? null : value * 100} onChange={(v) => set(items, (el) => ({ ...el, opacity: v / 100 }), 'opacity')} onCommit={seal} />
      </div>
    </Row>
  );
}

/* ───────────── Typography ───────────── */

type WithText = StickyElement | ElementOf<'text'> | ShapeElement;

function TypographySection({ items }: { items: WithText[] }) {
  const get = <K extends keyof TextStyle>(key: K) => common(items, (el) => el.text[key]);
  const patch = (change: Partial<TextStyle>, key: string) => set(items, (el) => ({ ...el, text: { ...el.text, ...change } }), key);
  return (
    <Section title={t('Typography')}>
      <Row label={t('Font')}>
        <Select
          quiet
          label={t('Font')}
          value={get('font') ?? 'sans'}
          options={[
            { value: 'sans', label: 'Inter', style: { fontFamily: FONT_STACKS.sans } },
            { value: 'serif', label: 'Source Serif', style: { fontFamily: FONT_STACKS.serif } },
            { value: 'mono', label: 'JetBrains Mono', style: { fontFamily: FONT_STACKS.mono } },
          ]}
          onChange={(font) => patch({ font }, 'font')}
        />
      </Row>
      <Row label={t('Weight')}>
        <Select
          quiet
          label={t('Weight')}
          value={String(get('weight') ?? 400)}
          options={[
            { value: '300', label: t('Light') },
            { value: '400', label: t('Regular') },
            { value: '500', label: t('Medium') },
            { value: '600', label: t('Semibold') },
            { value: '700', label: t('Bold') },
          ]}
          onChange={(weight) => patch({ weight: Number(weight) }, 'weight')}
        />
      </Row>
      <Row label={t('Size')}>
        <Pair>
          <NumberField label={t('Font size')} prefix="A" min={8} max={240} value={get('size')} onChange={(size) => patch({ size }, 'size')} onCommit={seal} />
          <NumberField label={t('Line height')} prefix="↕" min={0.8} max={3} step={0.05} digits={2} value={get('lineHeight')} onChange={(lineHeight) => patch({ lineHeight }, 'lineHeight')} onCommit={seal} />
        </Pair>
      </Row>
      <Row label={t('Alignment')}>
        <Segmented
          iconsOnly
          label={t('Alignment')}
          value={get('align')}
          options={[
            { value: 'left', label: t('Left'), icon: TextAlignStart },
            { value: 'center', label: t('Centre'), icon: TextAlignCenter },
            { value: 'right', label: t('Right'), icon: TextAlignEnd },
            { value: 'justify', label: t('Justify'), icon: TextAlignJustify },
          ]}
          onChange={(align) => patch({ align }, 'align')}
        />
      </Row>
      <Row label={t('Colour')}>
        <ColorField label={t('Text colour')} nullLabel={t('Automatic')} swatches={[SOLID_SWATCHES]} value={get('color')} onChange={(color) => patch({ color }, 'color')} onCommit={seal} />
      </Row>
    </Section>
  );
}

/* ───────────── Per type ───────────── */

function StickySection({ items }: { items: StickyElement[] }) {
  const color = common(items, (el) => el.color);
  return (
    <Section title={t('Appearance')}>
      <div className="flex justify-between py-0.5">
        {STICKY_COLORS.map((c) => (
          <SwatchButton key={c.value} size={26} swatch={c} selected={color === c.value} onSelect={() => set(items, (el) => ({ ...el, color: c.value }), 'color')} />
        ))}
      </div>
      <Row label={t('Custom')}>
        <ColorField label={t('Note colour')} mixed={color === null} swatches={[STICKY_COLORS, SOFT_SWATCHES]} value={color ?? '#FFF1A8'} onChange={(value) => value && set(items, (el) => ({ ...el, color: value }), 'color')} onCommit={seal} />
      </Row>
      <OpacityRow items={items} />
      <Toggle label={t('Title')} checked={items.every((el) => el.title !== null)} onChange={(on) => set(items, (el) => ({ ...el, title: on ? (el.title ?? '') : null }), 'title')} />
      <Toggle label={t('Grow with text')} checked={items.every((el) => el.autoHeight)} onChange={(autoHeight) => set(items, (el) => ({ ...el, autoHeight }), 'auto')} />
      <Toggle label={t('Shadow')} checked={items.every((el) => el.shadow)} onChange={(shadow) => set(items, (el) => ({ ...el, shadow }), 'shadow')} />
    </Section>
  );
}

const STROKE_STYLES = () =>
  [
    { value: 'solid', label: t('Solid') },
    { value: 'dashed', label: t('Dashed') },
    { value: 'dotted', label: t('Dotted') },
  ] as const;

function ShapeSection({ items }: { items: ShapeElement[] }) {
  const fill = common(items, (el) => el.fill);
  const stroke = common(items, (el) => el.stroke);
  const rounded = items.every((el) => !['rectangle', 'circle', 'ellipse'].includes(el.shape));
  return (
    <Section title={t('Appearance')}>
      <Row label={t('Shape')}>
        <Select
          quiet
          label={t('Shape')}
          value={common(items, (el) => el.shape) ?? 'rounded'}
          options={[
            { value: 'rectangle', label: t('Rectangle') },
            { value: 'rounded', label: t('Rounded rectangle') },
            { value: 'circle', label: t('Circle') },
            { value: 'ellipse', label: t('Ellipse') },
            { value: 'triangle', label: t('Triangle') },
            { value: 'diamond', label: t('Diamond') },
            { value: 'hexagon', label: t('Hexagon') },
          ]}
          onChange={(shape) =>
            set(items, (el) => ({ ...el, shape, ...(shape === 'circle' ? { w: Math.min(el.w, el.h), h: Math.min(el.w, el.h) } : {}) }), 'shape')
          }
        />
      </Row>
      <Row label={t('Fill')}>
        <ColorField label={t('Fill')} nullLabel={t('None')} swatches={[SOFT_SWATCHES, SOLID_SWATCHES]} value={fill} onChange={(value) => set(items, (el) => ({ ...el, fill: value }), 'fill')} onCommit={seal} />
      </Row>
      <Row label={t('Stroke')}>
        <ColorField label={t('Stroke')} nullLabel={t('None')} swatches={[SOLID_SWATCHES]} value={stroke} onChange={(value) => set(items, (el) => ({ ...el, stroke: value }), 'stroke')} onCommit={seal} />
      </Row>
      {items.some((el) => el.stroke) && (
        <>
          <Row label={t('Line')}>
            <Select quiet label={t('Line style')} value={common(items, (el) => el.strokeStyle) ?? 'solid'} options={STROKE_STYLES()} onChange={(strokeStyle) => set(items, (el) => ({ ...el, strokeStyle }), 'style')} />
          </Row>
          <Row label={t('Thickness')}>
            <NumberField label={t('Stroke width')} suffix=" px" min={0.5} max={32} step={0.5} digits={1} value={common(items, (el) => el.strokeWidth)} onChange={(strokeWidth) => set(items, (el) => ({ ...el, strokeWidth }), 'width')} onCommit={seal} />
          </Row>
        </>
      )}
      {rounded && (
        <Row label={t('Corners')}>
          <NumberField label={t('Corner radius')} suffix=" px" min={0} max={200} value={common(items, (el) => el.radius)} onChange={(radius) => set(items, (el) => ({ ...el, radius }), 'radius')} onCommit={seal} />
        </Row>
      )}
      <Row label={t('Label')}>
        <Segmented
          iconsOnly
          label={t('Label position')}
          value={common(items, (el) => el.verticalAlign)}
          options={[
            { value: 'top', label: t('Top'), icon: AlignVerticalJustifyStart },
            { value: 'middle', label: t('Middle'), icon: AlignVerticalJustifyCenter },
            { value: 'bottom', label: t('Bottom'), icon: AlignVerticalJustifyEnd },
          ]}
          onChange={(verticalAlign) => set(items, (el) => ({ ...el, verticalAlign }), 'valign')}
        />
      </Row>
      <OpacityRow items={items} />
      <Toggle label={t('Shadow')} checked={items.every((el) => el.shadow)} onChange={(shadow) => set(items, (el) => ({ ...el, shadow }), 'shadow')} />
    </Section>
  );
}

function ConnectorSection({ items }: { items: ConnectorElement[] }) {
  const heads = () =>
    [
      { value: 'none', label: t('None') },
      { value: 'arrow', label: t('Arrow') },
      { value: 'triangle', label: t('Triangle') },
      { value: 'dot', label: t('Dot') },
    ] as const;
  const single = items.length === 1 ? items[0]! : null;
  return (
    <Section title={t('Connector')}>
      <Row label={t('Path')}>
        <Select
          quiet
          label={t('Path')}
          value={common(items, (el) => el.kind) ?? 'curved'}
          options={[
            { value: 'straight', label: t('Straight') },
            { value: 'curved', label: t('Curved') },
            { value: 'elbow', label: t('Elbow') },
          ]}
          onChange={(kind) => set(items, (el) => ({ ...el, kind }), 'kind')}
        />
      </Row>
      <Row label={t('Colour')}>
        <ColorField label={t('Line colour')} swatches={[SOLID_SWATCHES]} mixed={common(items, (el) => el.stroke) === null} value={items[0]!.stroke} onChange={(stroke) => stroke && set(items, (el) => ({ ...el, stroke }), 'stroke')} onCommit={seal} />
      </Row>
      <Row label={t('Line')}>
        <Select quiet label={t('Line style')} value={common(items, (el) => el.strokeStyle) ?? 'solid'} options={STROKE_STYLES()} onChange={(strokeStyle) => set(items, (el) => ({ ...el, strokeStyle }), 'style')} />
      </Row>
      <Row label={t('Thickness')}>
        <NumberField label={t('Stroke width')} suffix=" px" min={0.5} max={32} step={0.5} digits={1} value={common(items, (el) => el.strokeWidth)} onChange={(strokeWidth) => set(items, (el) => ({ ...el, strokeWidth }), 'width')} onCommit={seal} />
      </Row>
      <Row label={t('Start')}>
        <Select quiet label={t('Start')} value={common(items, (el) => el.startHead) ?? 'none'} options={heads()} onChange={(startHead) => set(items, (el) => ({ ...el, startHead }), 'start')} />
      </Row>
      <Row label={t('End')}>
        <Select quiet label={t('End')} value={common(items, (el) => el.endHead) ?? 'none'} options={heads()} onChange={(endHead) => set(items, (el) => ({ ...el, endHead }), 'end')} />
      </Row>
      {single && (
        <Row label={t('Label')}>
          <input
            className="field field-quiet"
            aria-label={t('Connector label')}
            value={single.label}
            maxLength={200}
            placeholder={t('None')}
            onChange={(e) => set([single], (el) => ({ ...el, label: e.target.value }), 'label')}
            onBlur={seal}
          />
        </Row>
      )}
      <OpacityRow items={items} />
    </Section>
  );
}

function DrawingSection({ items }: { items: DrawingElement[] }) {
  const color = common(items, (el) => common(el.strokes.map((s) => ({ ...el, s })), (x) => x.s.color));
  return (
    <Section title={t('Drawing')}>
      <Row label={t('Colour')}>
        <ColorField
          label={t('Ink colour')}
          swatches={[SOLID_SWATCHES]}
          mixed={color === null}
          value={color ?? items[0]!.strokes[0]?.color ?? 'ink'}
          onChange={(value) => value && set(items, (el) => ({ ...el, strokes: el.strokes.map((s) => ({ ...s, color: value })) }), 'ink')}
          onCommit={seal}
        />
      </Row>
      <OpacityRow items={items} />
    </Section>
  );
}

async function replaceImage(el: ImageElement) {
  const [file] = await pickFiles('image/*');
  if (!file) return;
  try {
    const bitmap = await createImageBitmap(file);
    const asset = await putAsset(file, file.name);
    // Keep the width people laid out around; follow the new picture's proportions.
    const h = (el.w * bitmap.height) / bitmap.width;
    update<ImageElement>(el.id, { assetId: asset.id, naturalW: bitmap.width, naturalH: bitmap.height, crop: { x: 0, y: 0, w: 1, h: 1 }, h, y: el.y + (el.h - h) / 2 });
    bitmap.close();
  } catch (error) {
    console.error(error);
    toast('error', t('That image could not be read.'));
  }
}

function ImageSection({ items }: { items: ImageElement[] }) {
  const single = items.length === 1 ? items[0]! : null;
  return (
    <Section title={t('Image')}>
      {single && (
        <>
          <Pair>
            <Button icon={Crop} onClick={() => useEditor.setState({ croppingId: single.id })}>
              {t('Crop')}
            </Button>
            <Button icon={ImageUp} onClick={() => void replaceImage(single)}>
              {t('Replace')}
            </Button>
          </Pair>
          <Row label={t('Description')}>
            <input
              className="field field-quiet"
              aria-label={t('Image description for screen readers')}
              placeholder={t('For screen readers')}
              value={single.alt}
              maxLength={1000}
              onChange={(e) => set([single], (el) => ({ ...el, alt: e.target.value }), 'alt')}
              onBlur={seal}
            />
          </Row>
        </>
      )}
      <Row label={t('Corners')}>
        <NumberField label={t('Corner radius')} suffix=" px" min={0} max={400} value={common(items, (el) => el.radius)} onChange={(radius) => set(items, (el) => ({ ...el, radius }), 'radius')} onCommit={seal} />
      </Row>
      <OpacityRow items={items} />
      <Toggle label={t('Keep proportions')} checked={items.every((el) => el.lockRatio)} onChange={(lockRatio) => set(items, (el) => ({ ...el, lockRatio }), 'ratio')} />
      <Toggle label={t('Shadow')} checked={items.every((el) => el.shadow)} onChange={(shadow) => set(items, (el) => ({ ...el, shadow }), 'shadow')} />
    </Section>
  );
}

function FileSection({ el }: { el: FileElement }) {
  return (
    <Section title={isPdf(el) ? 'PDF' : t('File')}>
      <Row label={t('Name')}>
        <input
          className="field field-quiet"
          aria-label={t('File name')}
          value={el.name}
          maxLength={255}
          onChange={(e) => set([el], (x) => ({ ...x, name: e.target.value }), 'name')}
          onBlur={seal}
        />
      </Row>
      {isPdf(el) && el.pageCount > 1 && (
        <Row label={t('Page')}>
          <NumberField label={t('Page')} suffix={` / ${el.pageCount}`} min={1} max={el.pageCount} value={el.page} onChange={(page) => set([el], (x) => ({ ...x, page: Math.round(page) }), 'page')} onCommit={seal} />
        </Row>
      )}
      <Button icon={Download} onClick={() => void downloadAsset(el.assetId, el.name)}>
        {t('Download original')}
      </Button>
    </Section>
  );
}

function ChecklistSection({ items }: { items: ChecklistElement[] }) {
  const done = items.reduce((n, el) => n + el.items.filter((i) => i.done).length, 0);
  return (
    <Section title={t('Checklist')}>
      <Row label={t('Colour')}>
        <ColorField label={t('Checkbox colour')} swatches={[SOLID_SWATCHES]} value={items[0]!.color} onChange={(color) => color && set(items, (el) => ({ ...el, color }), 'color')} onCommit={seal} />
      </Row>
      <Toggle label={t('Hide completed')} checked={items.every((el) => el.hideDone)} onChange={(hideDone) => set(items, (el) => ({ ...el, hideDone }), 'hide')} />
      <OpacityRow items={items} />
      <Button
        disabled={!done}
        onClick={() =>
          update<ChecklistElement>(items.map((el) => el.id), (el) => ({ ...el, items: el.items.filter((i) => !i.done) }))
        }
      >
        {done ? tn(done, 'Remove {n} completed task', 'Remove {n} completed tasks') : t('No completed tasks')}
      </Button>
    </Section>
  );
}

function TableSection({ el }: { el: TableElement }) {
  const focus = useTableFocus();
  const active = focus.id === el.id && el.rows[focus.row]?.[focus.col] ? focus : null;
  const cell = active ? el.rows[active.row]![active.col]! : null;
  const edit = (change: (x: TableElement) => TableElement) => update<TableElement>(el.id, change);
  const at = active ?? { row: el.rows.length - 1, col: el.columns.length - 1 };
  const op = (icon: LucideIcon, label: string, run: () => void, disabled = false) => (
    <IconButton key={label} icon={icon} label={label} tooltip="top" disabled={disabled} onClick={run} />
  );
  return (
    <>
      <Section title={t('Table')}>
        <Toggle label={t('Header row')} checked={el.headerRow} onChange={(headerRow) => edit((x) => ({ ...x, headerRow }))} />
        <Toggle label={t('Header column')} checked={el.headerColumn} onChange={(headerColumn) => edit((x) => ({ ...x, headerColumn }))} />
        <Row label={t('Rows')}>
          <div className="flex justify-end gap-0.5">
            {op(BetweenVerticalEnd, t('Insert row above'), () => edit((x) => insertRow(x, at.row)))}
            {op(BetweenVerticalStart, t('Insert row below'), () => edit((x) => insertRow(x, at.row + 1)))}
            {op(Trash2, t('Delete row'), () => edit((x) => removeRow(x, at.row)), el.rows.length < 2)}
          </div>
        </Row>
        <Row label={t('Columns')}>
          <div className="flex justify-end gap-0.5">
            {op(BetweenHorizontalEnd, t('Insert column left'), () => edit((x) => insertColumn(x, at.col)))}
            {op(BetweenHorizontalStart, t('Insert column right'), () => edit((x) => insertColumn(x, at.col + 1)))}
            {op(Trash2, t('Delete column'), () => edit((x) => removeColumn(x, at.col)), el.columns.length < 2)}
          </div>
        </Row>
      </Section>
      {active && cell && (
        <Section title={t('Cell {r} × {c}', { r: active.row + 1, c: active.col + 1 })}>
          <Row label={t('Fill')}>
            <ColorField label={t('Cell fill')} nullLabel={t('None')} swatches={[SOFT_SWATCHES]} value={cell.fill} onChange={(fill) => set([el], (x) => patchCell(x, active.row, active.col, { fill }), `cellfill:${active.row}:${active.col}`)} onCommit={seal} />
          </Row>
          <Row label={t('Alignment')}>
            <Segmented
              iconsOnly
              label={t('Alignment')}
              value={cell.align}
              options={[
                { value: 'left', label: t('Left'), icon: TextAlignStart },
                { value: 'center', label: t('Centre'), icon: TextAlignCenter },
                { value: 'right', label: t('Right'), icon: TextAlignEnd },
              ]}
              onChange={(align) => edit((x) => patchCell(x, active.row, active.col, { align }))}
            />
          </Row>
          <Button
            icon={Columns3}
            onClick={() => edit((x) => ({ ...x, rows: x.rows.map((row) => row.with(active.col, { ...row[active.col]!, align: cell.align })) }))}
          >
            {t('Align whole column')}
          </Button>
        </Section>
      )}
    </>
  );
}

function CodeSection({ el }: { el: CodeElement }) {
  return (
    <Section title={t('Code block')}>
      <Row label={t('Language')}>
        <Select quiet label={t('Language')} value={el.language} options={LANGUAGES} onChange={(language) => update<CodeElement>(el.id, { language })} />
      </Row>
      <Row label={t('Title')}>
        <input
          className="field field-quiet"
          aria-label={t('Title')}
          placeholder={t('None')}
          value={el.title}
          maxLength={200}
          onChange={(e) => set([el], (x) => ({ ...x, title: e.target.value }), 'title')}
          onBlur={seal}
        />
      </Row>
      <Toggle label={t('Line numbers')} checked={el.lineNumbers} onChange={(lineNumbers) => update<CodeElement>(el.id, { lineNumbers })} />
    </Section>
  );
}

/* ───────────── Arrangement ───────────── */

function ArrangeSection({ items }: { items: BoardElement[] }) {
  const locked = items.every((el) => el.locked);
  const button = (id: string, icon: LucideIcon) => {
    const c = command(id);
    return <IconButton key={id} icon={icon} label={t(c.title)} shortcut={c.shortcut} tooltip="top" disabled={!isEnabled(c)} onClick={c.run} />;
  };
  return (
    <Section title={t('Arrange')}>
      {items.length > 1 && (
        <>
          <div className="flex justify-between">
            {button('align.left', AlignStartVertical)}
            {button('align.center', AlignCenterVertical)}
            {button('align.right', AlignEndVertical)}
            {button('align.top', AlignStartHorizontal)}
            {button('align.middle', AlignCenterHorizontal)}
            {button('align.bottom', AlignEndHorizontal)}
          </div>
          <div className="flex justify-between">
            {button('distribute.x', AlignHorizontalSpaceAround)}
            {button('distribute.y', AlignVerticalSpaceAround)}
            {button('arrange.group', Group)}
            {button('arrange.ungroup', Ungroup)}
          </div>
        </>
      )}
      <div className="flex justify-between">
        {button('arrange.front', BringToFront)}
        {button('arrange.forward', ArrowUpToLine)}
        {button('arrange.backward', ArrowDownToLine)}
        {button('arrange.back', SendToBack)}
        {items.length === 1 && items[0]!.groupId && button('arrange.ungroup', Ungroup)}
        {button(locked ? 'arrange.unlock' : 'arrange.lock', locked ? LockOpen : Lock)}
        {button('edit.duplicate', CopyPlus)}
        {button('edit.delete', Trash2)}
      </div>
    </Section>
  );
}

function BoundsInfo({ items }: { items: BoardElement[] }) {
  if (items.length < 2) return null;
  const boxes = items.map((el) => elementBounds(el, lookup));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x;
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - y;
  return (
    <span className="tnum text-caption text-ink-2">
      {Math.round(w)} × {Math.round(h)}
    </span>
  );
}

function SelectionPanel({ items }: { items: BoardElement[] }) {
  const types = new Set<ElementType>(items.map((el) => el.type));
  const type = types.size === 1 ? items[0]!.type : null;
  const only = items.length === 1 ? items[0]! : null;
  const textual = items.every((el) => el.type === 'sticky' || el.type === 'text' || el.type === 'shape');
  return (
    <>
      <TransformSection items={items} />
      {type === 'sticky' && <StickySection items={items as StickyElement[]} />}
      {type === 'shape' && <ShapeSection items={items as ShapeElement[]} />}
      {type === 'connector' && <ConnectorSection items={items as ConnectorElement[]} />}
      {type === 'drawing' && <DrawingSection items={items as DrawingElement[]} />}
      {type === 'image' && <ImageSection items={items as ImageElement[]} />}
      {type === 'checklist' && <ChecklistSection items={items as ChecklistElement[]} />}
      {only?.type === 'file' && <FileSection el={only} />}
      {only?.type === 'table' && <TableSection el={only} />}
      {only?.type === 'code' && <CodeSection el={only} />}
      {textual && <TypographySection items={items as WithText[]} />}
      {(type === null || type === 'text' || type === 'code' || type === 'table' || type === 'file') && (
        <Section title={t('Appearance')}>
          <OpacityRow items={items} />
        </Section>
      )}
      <ArrangeSection items={items} />
    </>
  );
}

/* ───────────── Board ───────────── */

function BoardPanel() {
  const board = useEditor((s) => s.board)!;
  const folders = useLiveQuery(() => db.folders.orderBy('order').toArray(), []) ?? [];
  const canvas = (patch: Partial<CanvasConfig>) => patchBoard({ canvas: { ...board.canvas, ...patch } });
  return (
    <>
      <Section title={t('Board')}>
        <Row label={t('Colour')}>
          <div className="flex justify-between">
            {BOARD_COLORS.map((c) => (
              <SwatchButton key={c} size={18} swatch={{ name: c[0]!.toUpperCase() + c.slice(1), value: c }} selected={board.color === c} onSelect={() => patchBoard({ color: c })} />
            ))}
          </div>
        </Row>
        <Row label={t('Folder')}>
          <Select
            quiet
            label={t('Folder')}
            value={board.folderId ?? 'none'}
            options={[{ value: 'none', label: t('No folder') }, ...folders.map((f) => ({ value: f.id, label: f.name }))]}
            onChange={(id) => patchBoard({ folderId: id === 'none' ? null : id })}
          />
        </Row>
      </Section>
      <Section title={t('Canvas')}>
        <Segmented
          iconsOnly
          label={t('Background')}
          value={board.canvas.grid}
          options={[
            { value: 'dots', label: t('Dots'), icon: Grip },
            { value: 'grid', label: t('Grid'), icon: Grid3x3 },
            { value: 'lines', label: t('Lines'), icon: Rows3 },
            { value: 'blank', label: t('Blank'), icon: Square },
          ]}
          onChange={(grid) => canvas({ grid })}
        />
        <Row label={t('Grid size')}>
          <NumberField label={t('Grid size')} suffix=" px" min={8} max={120} value={board.canvas.gridSize} onChange={(gridSize) => canvas({ gridSize })} />
        </Row>
        <Toggle label={t('Snap to grid')} checked={board.canvas.snapToGrid} onChange={(snapToGrid) => canvas({ snapToGrid })} />
        <Toggle label={t('Smart guides')} checked={board.canvas.smartGuides} onChange={(smartGuides) => canvas({ smartGuides })} />
      </Section>
      <Section title={t('Manage')}>
        <Button icon={History} onClick={() => openDialog({ kind: 'versions' })}>
          {t('Version history')}
        </Button>
        <Button icon={LayoutTemplate} onClick={() => openDialog({ kind: 'save-template' })}>
          {t('Save as template')}
        </Button>
      </Section>
    </>
  );
}

/* ───────────── Shell ───────────── */

export function Inspector() {
  const selection = useEditor((s) => s.selection);
  const elements = useEditor((s) => s.elements);
  const cropping = useEditor((s) => s.croppingId);
  const pinned = useUi((s) => s.inspectorOpen);
  const phone = useMediaQuery('(max-width: 639px)');
  const narrow = useMediaQuery('(max-width: 859px)');
  const minimap = useMinimap();
  const controls = useDragControls();
  const items = selection.flatMap((id) => elements[id] ?? []);
  // Small screens only show it on request, so it never covers what was just tapped.
  const open = !cropping && (pinned || (items.length > 0 && !narrow));
  const close = () => useUi.setState({ inspectorOpen: false });
  const title = items.length === 0 ? t('Board settings') : items.length === 1 ? elementName(items[0]!.type) : tn(items.length, '{n} element', '{n} elements');

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key={phone ? 'sheet' : 'panel'}
          data-overlay-ui
          aria-label={t('Inspector')}
          initial={phone ? { y: '100%' } : { opacity: 0, x: 14 }}
          animate={phone ? { y: 0 } : { opacity: 1, x: 0 }}
          exit={phone ? { y: '100%' } : { opacity: 0, x: 14, transition: { duration: 0.12 } }}
          transition={{ duration: phone ? 0.24 : 0.18, ease: [0.22, 0.8, 0.3, 1] }}
          {...(phone
            ? {
                drag: 'y' as const,
                dragControls: controls,
                dragListener: false,
                dragConstraints: { top: 0, bottom: 0 },
                dragElastic: { top: 0, bottom: 0.7 },
                onDragEnd: (_: unknown, info: { offset: { y: number }; velocity: { y: number } }) => {
                  if (info.offset.y > 90 || info.velocity.y > 500) close();
                },
              }
            : {})}
          style={phone ? undefined : ({ '--below': minimap ? `${MINIMAP.height + 74}px` : '66px' } as React.CSSProperties)}
          className={
            phone
              ? 'material absolute inset-x-0 bottom-0 z-40 flex max-h-[62dvh] flex-col rounded-t-dialog border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)]'
              : 'material absolute top-[calc(64px+env(safe-area-inset-top))] right-3 z-20 flex max-h-[calc(100%-var(--below)-64px)] w-[272px] flex-col rounded-[16px]'
          }
        >
          {phone && (
            <div className="flex h-6 shrink-0 touch-none items-center justify-center" onPointerDown={(e) => controls.start(e)} aria-hidden>
              <span className="h-1 w-9 rounded-full bg-line-strong" />
            </div>
          )}
          <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--material-line)] pr-2 pl-3.5">
            <h2 className="tight truncate text-small font-semibold">{title}</h2>
            <span className="flex items-center gap-1.5">
              <BoundsInfo items={items} />
              {(pinned || phone) && <IconButton icon={X} size={26} iconSize={14} label={t('Close')} tooltip={false} onClick={close} />}
            </span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{items.length ? <SelectionPanel items={items} /> : <BoardPanel />}</div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
