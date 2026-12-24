import { create } from 'zustand';
import type { Brush, ColorValue, ConnectorKind, ShapeKind } from '@/types/model';

export type Tool =
  | 'select'
  | 'hand'
  | 'text'
  | 'sticky'
  | 'shape'
  | 'pen'
  | 'connector'
  | 'line'
  | 'arrow'
  | 'checklist'
  | 'table'
  | 'code';

export type DrawMode = Brush | 'eraser';

interface BrushSettings {
  color: ColorValue;
  size: number;
  opacity: number;
}

interface ToolState {
  tool: Tool;
  /** Keep the tool after placing an element instead of returning to Select. */
  sticky: boolean;
  shape: ShapeKind;
  connector: ConnectorKind;
  stickyColor: ColorValue;
  drawMode: DrawMode;
  brushes: Record<Brush, BrushSettings>;
  /** A stylus was used, so fingers pan instead of drawing. */
  penDetected: boolean;
}

export const useTools = create<ToolState>(() => ({
  tool: 'select',
  sticky: false,
  shape: 'rounded',
  connector: 'curved',
  stickyColor: '#FFF1A8',
  drawMode: 'pen',
  brushes: {
    pen: { color: 'ink', size: 4, opacity: 1 },
    pencil: { color: 'gray', size: 3, opacity: 0.85 },
    highlighter: { color: 'yellow', size: 18, opacity: 0.4 },
  },
  penDetected: false,
}));

export const setTool = (tool: Tool, extra: Partial<ToolState> = {}) => useTools.setState({ tool, ...extra });

export const setBrush = (brush: Brush, patch: Partial<BrushSettings>) =>
  useTools.setState((s) => ({ brushes: { ...s.brushes, [brush]: { ...s.brushes[brush], ...patch } } }));
