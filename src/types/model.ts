/** Persistent data model. Everything in this file is plain JSON plus Blobs for assets. */

export const SCHEMA_VERSION = 1;

export type Id = string;

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* ───────────── Colours ───────────── */

/** Either a palette token such as `ink` or `blue-soft` (adapts to the theme) or a `#rrggbb` value. */
export type ColorValue = string;

/* ───────────── Rich text ───────────── */

export interface RichMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  marks?: RichMark[];
  text?: string;
}

export type FontFamily = 'sans' | 'serif' | 'mono';
export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export interface TextStyle {
  font: FontFamily;
  size: number;
  weight: number;
  align: TextAlign;
  lineHeight: number;
  /** `null` picks a readable colour for whatever is behind the text. */
  color: ColorValue | null;
}

/* ───────────── Elements ───────────── */

export type ElementType =
  | 'sticky'
  | 'text'
  | 'shape'
  | 'connector'
  | 'drawing'
  | 'image'
  | 'file'
  | 'checklist'
  | 'table'
  | 'code';

export interface ElementBase extends Rect {
  id: Id;
  boardId: Id;
  /** Degrees, clockwise, around the centre. */
  rotation: number;
  /** Stacking order, ascending. */
  z: number;
  /** 0–1 */
  opacity: number;
  locked: boolean;
  groupId: Id | null;
  createdAt: number;
  updatedAt: number;
}

export interface StickyElement extends ElementBase {
  type: 'sticky';
  color: ColorValue;
  /** `null` hides the title row. */
  title: string | null;
  content: RichNode;
  text: TextStyle;
  autoHeight: boolean;
  shadow: boolean;
}

export interface TextElement extends ElementBase {
  type: 'text';
  content: RichNode;
  text: TextStyle;
}

export type ShapeKind =
  | 'rectangle'
  | 'rounded'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'hexagon';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';

export interface ShapeElement extends ElementBase {
  type: 'shape';
  shape: ShapeKind;
  fill: ColorValue | null;
  stroke: ColorValue | null;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  radius: number;
  content: RichNode;
  text: TextStyle;
  verticalAlign: 'top' | 'middle' | 'bottom';
  shadow: boolean;
}

export type Side = 'top' | 'right' | 'bottom' | 'left';
export type Anchor = 'auto' | Side;

/** `x`/`y` are the free position; they are kept as a fallback when the target disappears. */
export interface Endpoint extends Point {
  elementId: Id | null;
  anchor: Anchor;
}

export type ConnectorKind = 'straight' | 'curved' | 'elbow';
export type ArrowHead = 'none' | 'arrow' | 'triangle' | 'dot';

export interface ConnectorElement extends ElementBase {
  type: 'connector';
  kind: ConnectorKind;
  from: Endpoint;
  to: Endpoint;
  stroke: ColorValue;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  startHead: ArrowHead;
  endHead: ArrowHead;
  label: string;
}

export type Brush = 'pen' | 'pencil' | 'highlighter';

export interface Stroke {
  brush: Brush;
  color: ColorValue;
  size: number;
  opacity: number;
  /** `[x, y, pressure]` relative to the drawing's natural size. */
  points: [number, number, number][];
}

export interface DrawingElement extends ElementBase {
  type: 'drawing';
  strokes: Stroke[];
  /** Size of the coordinate space the strokes were captured in. */
  naturalW: number;
  naturalH: number;
}

/** Fractions (0–1) of the source image that stay visible. */
export type Crop = Rect;

export interface ImageElement extends ElementBase {
  type: 'image';
  assetId: Id;
  alt: string;
  naturalW: number;
  naturalH: number;
  crop: Crop;
  radius: number;
  lockRatio: boolean;
  shadow: boolean;
}

export interface FileElement extends ElementBase {
  type: 'file';
  assetId: Id;
  name: string;
  mime: string;
  size: number;
  /** Current page, 1-based. Only meaningful for PDFs. */
  page: number;
  pageCount: number;
}

export interface ChecklistItem {
  id: Id;
  text: string;
  done: boolean;
}

export interface ChecklistElement extends ElementBase {
  type: 'checklist';
  title: string;
  items: ChecklistItem[];
  hideDone: boolean;
  color: ColorValue;
}

export interface TableCell {
  text: string;
  fill: ColorValue | null;
  align: 'left' | 'center' | 'right';
}

export interface TableElement extends ElementBase {
  type: 'table';
  /** Column widths; they always add up to `w`. */
  columns: number[];
  rows: TableCell[][];
  headerRow: boolean;
  headerColumn: boolean;
}

export interface CodeElement extends ElementBase {
  type: 'code';
  code: string;
  language: string;
  lineNumbers: boolean;
  title: string;
}

export type BoardElement =
  | StickyElement
  | TextElement
  | ShapeElement
  | ConnectorElement
  | DrawingElement
  | ImageElement
  | FileElement
  | ChecklistElement
  | TableElement
  | CodeElement;

export type ElementOf<T extends ElementType> = Extract<BoardElement, { type: T }>;

/* ───────────── Workspace ───────────── */

export interface Workspace {
  id: Id;
  name: string;
  createdAt: number;
}

export type FolderIcon = 'folder' | 'user' | 'school' | 'briefcase' | 'layers';

export interface Folder {
  id: Id;
  workspaceId: Id;
  name: string;
  icon: FolderIcon;
  order: number;
  createdAt: number;
}

export type GridType = 'dots' | 'grid' | 'lines' | 'blank';

export interface CanvasConfig {
  grid: GridType;
  gridSize: number;
  snapToGrid: boolean;
  smartGuides: boolean;
}

export interface Viewport extends Point {
  zoom: number;
}

export type BoardColor = 'gray' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'pink';

export interface Board {
  id: Id;
  workspaceId: Id;
  name: string;
  color: BoardColor;
  folderId: Id | null;
  favorite: boolean;
  canvas: CanvasConfig;
  /** `null` until the board is opened once: it then fits its content. */
  viewport: Viewport | null;
  createdAt: number;
  updatedAt: number;
  openedAt: number | null;
  /** Set while the board sits in the trash. */
  trashedAt: number | null;
  elementCount: number;
  schemaVersion: number;
}

export interface Asset {
  id: Id;
  name: string;
  mime: string;
  size: number;
  /** SHA-256 of the content, used to store identical files once. */
  hash: string | null;
  blob: Blob;
  createdAt: number;
}

export interface BoardSnapshot {
  id: Id;
  boardId: Id;
  createdAt: number;
  reason: 'auto' | 'manual' | 'before-restore';
  elementCount: number;
  elements: BoardElement[];
  schemaVersion: number;
}

export interface Thumbnail {
  boardId: Id;
  light: Blob;
  dark: Blob;
  updatedAt: number;
}

export type TemplateCategory =
  | 'Education'
  | 'Productivity'
  | 'Brainstorming'
  | 'Software Development'
  | 'Business'
  | 'Personal';

export interface Template {
  id: Id;
  name: string;
  description: string;
  category: TemplateCategory;
  canvas: CanvasConfig;
  color: BoardColor;
  elements: BoardElement[];
  /** Built-in templates ship with the app; custom ones are saved by the user. */
  builtIn: boolean;
  createdAt: number;
}

/* ───────────── Preferences ───────────── */

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentName = 'blue' | 'teal' | 'green' | 'orange' | 'red' | 'pink' | 'graphite';
export type BoardSort = 'updated' | 'created' | 'name';

export interface UserPreferences {
  language: 'system' | 'en' | 'it';
  startup: 'home' | 'last-board';
  theme: ThemeMode;
  accent: AccentName;
  density: 'comfortable' | 'compact';
  motion: 'system' | 'reduced';
  canvas: CanvasConfig;
  defaultZoom: number;
  boardColor: BoardColor;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  boardView: 'grid' | 'list';
  boardSort: BoardSort;
  minimapOpen: boolean;
  onboarded: boolean;
  lastBoardId: Id | null;
  lastBackupAt: number | null;
  backupReminderAfter: number | null;
}
