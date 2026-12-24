import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowDownToLine,
  ArrowUpToLine,
  BringToFront,
  Circle,
  ClipboardPaste,
  Code2,
  Copy,
  CopyPlus,
  Diamond,
  Eraser,
  FileUp,
  Focus,
  Group,
  Hand,
  Hexagon,
  Highlighter,
  History,
  ImageDown,
  ImagePlus,
  LayoutTemplate,
  ListChecks,
  Lock,
  LockOpen,
  Map as MapIcon,
  Maximize,
  Minus,
  MousePointer2,
  MoveUpRight,
  PanelRight,
  Pencil,
  PenLine,
  Redo2,
  Scissors,
  Search,
  SendToBack,
  Spline,
  Square,
  SquareDashedMousePointer,
  SquareRoundCorner,
  StickyNote,
  Table2,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Ungroup,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import { pickFiles } from '@/lib/download';
import { addFiles } from '@/services/importFiles';
import { redo, selectedElements, undo, useEditor } from '@/stores/editor';
import { setPreferences, usePreferences } from '@/stores/preferences';
import { setTool, useTools, type DrawMode, type Tool } from '@/stores/tools';
import { openDialog, useUi } from '@/stores/ui';
import { visibleRect } from '@/stores/viewport';
import type { ShapeKind } from '@/types/model';
import {
  alignSelection,
  changeOrder,
  deleteSelection,
  distributeSelection,
  duplicateSelection,
  fitContent,
  fitSelection,
  groupSelection,
  resetZoom,
  selectAll,
  toggleLock,
  ungroupSelection,
  zoomStep,
} from './actions';
import { copySelection, cutSelection, pasteFromMenu } from './clipboard';

export type CommandGroup = 'Tools' | 'Insert' | 'Edit' | 'Arrange' | 'View' | 'Board';

export interface Command {
  id: string;
  /** i18n key */
  title: string;
  group: CommandGroup;
  icon: LucideIcon;
  shortcut?: string;
  /** Extra words that should find this command in the palette. */
  keywords?: string;
  enabled?: () => boolean;
  run: () => void;
}

const count = () => useEditor.getState().selection.length;
const hasSelection = () => count() > 0;
const multiple = () => count() > 1;
const viewCenter = () => {
  const r = visibleRect();
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};

const tool = (id: Tool, title: string, icon: LucideIcon, shortcut?: string, keywords?: string): Command => ({
  id: `tool.${id}`,
  title,
  group: ['select', 'hand'].includes(id) ? 'Tools' : 'Insert',
  icon,
  run: () => setTool(id),
  ...(shortcut ? { shortcut } : {}),
  ...(keywords ? { keywords } : {}),
});

const shape = (kind: ShapeKind, title: string, icon: LucideIcon, shortcut?: string): Command => ({
  id: `shape.${kind}`,
  title,
  group: 'Insert',
  icon,
  keywords: 'shape',
  run: () => setTool('shape', { shape: kind }),
  ...(shortcut ? { shortcut } : {}),
});

const draw = (mode: DrawMode, title: string, icon: LucideIcon, shortcut?: string): Command => ({
  id: `draw.${mode}`,
  title,
  group: 'Insert',
  icon,
  keywords: 'draw ink sketch',
  run: () => setTool('pen', { drawMode: mode }),
  ...(shortcut ? { shortcut } : {}),
});

/** Every action of the editor, in one place. */
export const COMMANDS: Command[] = [
  tool('select', 'Select', MousePointer2, 'V', 'cursor pointer'),
  tool('hand', 'Hand', Hand, 'H', 'pan move'),
  tool('sticky', 'Sticky note', StickyNote, 'N', 'post-it'),
  tool('text', 'Text', Type, 'T', 'paragraph title'),
  shape('rectangle', 'Rectangle', Square, 'R'),
  shape('rounded', 'Rounded rectangle', SquareRoundCorner),
  shape('circle', 'Circle', Circle, 'O'),
  shape('ellipse', 'Ellipse', Circle),
  shape('triangle', 'Triangle', Triangle),
  shape('diamond', 'Diamond', Diamond),
  shape('hexagon', 'Hexagon', Hexagon),
  tool('arrow', 'Arrow', MoveUpRight, 'A'),
  tool('line', 'Line', Minus, 'L'),
  tool('connector', 'Connector', Spline, 'C', 'link relation'),
  draw('pen', 'Pen', PenLine, 'P'),
  draw('pencil', 'Pencil', Pencil),
  draw('highlighter', 'Highlighter', Highlighter, 'M'),
  draw('eraser', 'Eraser', Eraser, 'E'),
  tool('checklist', 'Checklist', ListChecks, 'K', 'todo task'),
  tool('table', 'Table', Table2, 'B', 'grid'),
  tool('code', 'Code block', Code2, undefined, 'snippet'),
  {
    id: 'insert.image',
    title: 'Image',
    group: 'Insert',
    icon: ImagePlus,
    shortcut: 'I',
    keywords: 'photo picture upload',
    run: () => void pickFiles('image/*', true).then((files) => addFiles(files, viewCenter())),
  },
  {
    id: 'insert.file',
    title: 'File or PDF',
    group: 'Insert',
    icon: FileUp,
    shortcut: 'F',
    keywords: 'document attachment upload',
    run: () => void pickFiles('', true).then((files) => addFiles(files, viewCenter())),
  },

  { id: 'edit.undo', title: 'Undo', group: 'Edit', icon: Undo2, shortcut: 'Mod+Z', enabled: () => useEditor.getState().past.length > 0, run: undo },
  { id: 'edit.redo', title: 'Redo', group: 'Edit', icon: Redo2, shortcut: 'Mod+Shift+Z', enabled: () => useEditor.getState().future.length > 0, run: redo },
  { id: 'edit.cut', title: 'Cut', group: 'Edit', icon: Scissors, shortcut: 'Mod+X', enabled: hasSelection, run: () => cutSelection() },
  { id: 'edit.copy', title: 'Copy', group: 'Edit', icon: Copy, shortcut: 'Mod+C', enabled: hasSelection, run: () => void copySelection() },
  { id: 'edit.paste', title: 'Paste', group: 'Edit', icon: ClipboardPaste, shortcut: 'Mod+V', run: () => void pasteFromMenu(null) },
  { id: 'edit.duplicate', title: 'Duplicate', group: 'Edit', icon: CopyPlus, shortcut: 'Mod+D', enabled: hasSelection, run: duplicateSelection },
  { id: 'edit.selectAll', title: 'Select all', group: 'Edit', icon: SquareDashedMousePointer, shortcut: 'Mod+A', run: selectAll },
  { id: 'edit.delete', title: 'Delete', group: 'Edit', icon: Trash2, shortcut: 'Delete', enabled: hasSelection, run: deleteSelection },
  { id: 'edit.find', title: 'Find on board', group: 'Edit', icon: Search, shortcut: 'Mod+F', run: () => useUi.setState({ findOpen: true }) },

  { id: 'arrange.group', title: 'Group', group: 'Arrange', icon: Group, shortcut: 'Mod+G', enabled: multiple, run: groupSelection },
  { id: 'arrange.ungroup', title: 'Ungroup', group: 'Arrange', icon: Ungroup, shortcut: 'Mod+Shift+G', enabled: () => selectedElements().some((el) => el.groupId), run: ungroupSelection },
  { id: 'arrange.lock', title: 'Lock', group: 'Arrange', icon: Lock, shortcut: 'Mod+Shift+L', enabled: () => hasSelection() && !selectedElements().every((el) => el.locked), run: toggleLock },
  { id: 'arrange.unlock', title: 'Unlock', group: 'Arrange', icon: LockOpen, shortcut: 'Mod+Shift+L', enabled: () => hasSelection() && selectedElements().every((el) => el.locked), run: toggleLock },
  { id: 'arrange.front', title: 'Bring to front', group: 'Arrange', icon: BringToFront, shortcut: 'Shift+]', enabled: hasSelection, run: () => changeOrder('front') },
  { id: 'arrange.forward', title: 'Bring forward', group: 'Arrange', icon: ArrowUpToLine, shortcut: ']', enabled: hasSelection, run: () => changeOrder('forward') },
  { id: 'arrange.backward', title: 'Send backward', group: 'Arrange', icon: ArrowDownToLine, shortcut: '[', enabled: hasSelection, run: () => changeOrder('backward') },
  { id: 'arrange.back', title: 'Send to back', group: 'Arrange', icon: SendToBack, shortcut: 'Shift+[', enabled: hasSelection, run: () => changeOrder('back') },
  { id: 'align.left', title: 'Align left', group: 'Arrange', icon: AlignStartVertical, enabled: multiple, run: () => alignSelection('left') },
  { id: 'align.center', title: 'Align centre', group: 'Arrange', icon: AlignCenterVertical, enabled: multiple, run: () => alignSelection('center') },
  { id: 'align.right', title: 'Align right', group: 'Arrange', icon: AlignEndVertical, enabled: multiple, run: () => alignSelection('right') },
  { id: 'align.top', title: 'Align top', group: 'Arrange', icon: AlignStartHorizontal, enabled: multiple, run: () => alignSelection('top') },
  { id: 'align.middle', title: 'Align middle', group: 'Arrange', icon: AlignCenterHorizontal, enabled: multiple, run: () => alignSelection('middle') },
  { id: 'align.bottom', title: 'Align bottom', group: 'Arrange', icon: AlignEndHorizontal, enabled: multiple, run: () => alignSelection('bottom') },
  { id: 'distribute.x', title: 'Distribute horizontally', group: 'Arrange', icon: AlignHorizontalSpaceAround, enabled: () => count() > 2, run: () => distributeSelection('x') },
  { id: 'distribute.y', title: 'Distribute vertically', group: 'Arrange', icon: AlignVerticalSpaceAround, enabled: () => count() > 2, run: () => distributeSelection('y') },

  { id: 'view.zoomIn', title: 'Zoom in', group: 'View', icon: ZoomIn, shortcut: '+', run: () => zoomStep(1) },
  { id: 'view.zoomOut', title: 'Zoom out', group: 'View', icon: ZoomOut, shortcut: '-', run: () => zoomStep(-1) },
  { id: 'view.reset', title: 'Reset zoom', group: 'View', icon: Focus, shortcut: '0', keywords: '100%', run: resetZoom },
  { id: 'view.fit', title: 'Fit to content', group: 'View', icon: Maximize, shortcut: '1', run: () => fitContent() },
  { id: 'view.fitSelection', title: 'Zoom to selection', group: 'View', icon: SquareDashedMousePointer, shortcut: '2', enabled: hasSelection, run: fitSelection },
  { id: 'view.minimap', title: 'Toggle minimap', group: 'View', icon: MapIcon, run: () => setPreferences({ minimapOpen: !usePreferences.getState().minimapOpen }) },
  { id: 'view.inspector', title: 'Toggle inspector', group: 'View', icon: PanelRight, shortcut: 'Mod+.', run: () => useUi.setState((s) => ({ inspectorOpen: !s.inspectorOpen })) },

  { id: 'board.export', title: 'Export board', group: 'Board', icon: ImageDown, shortcut: 'Mod+E', keywords: 'png svg pdf jpeg download', run: () => openDialog({ kind: 'export', scope: hasSelection() ? 'selection' : 'board' }) },
  { id: 'board.versions', title: 'Version history', group: 'Board', icon: History, keywords: 'snapshot restore', run: () => openDialog({ kind: 'versions' }) },
  { id: 'board.template', title: 'Save as template', group: 'Board', icon: LayoutTemplate, run: () => openDialog({ kind: 'save-template' }) },
];

const byId = new Map(COMMANDS.map((c) => [c.id, c]));
export const command = (id: string): Command => {
  const c = byId.get(id);
  if (!c) throw new Error(`Unknown command: ${id}`);
  return c;
};

export const isEnabled = (c: Command) => c.enabled?.() ?? true;
export const currentToolId = () => {
  const { tool: id, shape: kind, drawMode } = useTools.getState();
  return id === 'shape' ? `shape.${kind}` : id === 'pen' ? `draw.${drawMode}` : `tool.${id}`;
};
