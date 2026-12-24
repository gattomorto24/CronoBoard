import type { FontFamily, GridType, Rect } from '@/types/model';

/**
 * A board flattened into plain drawing instructions, in board coordinates.
 * The same list feeds the canvas backend (PNG, JPEG, PDF, thumbnails) and the SVG one,
 * so every export format shows the same thing.
 */

export interface Shadow {
  y: number;
  blur: number;
  spread: number;
  color: string;
  alpha: number;
}

export interface FontSpec {
  family: FontFamily;
  size: number;
  weight: number;
  italic: boolean;
}

export interface RectPrim {
  k: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  fill?: string;
  stroke?: string;
  sw?: number;
  alpha?: number;
  shadows?: Shadow[];
}

export interface PathPrim {
  k: 'path';
  d: string;
  fill?: string;
  stroke?: string;
  sw?: number;
  dash?: number[];
  cap?: 'butt' | 'round';
  alpha?: number;
  shadows?: Shadow[];
}

export interface TextPrim {
  k: 'text';
  x: number;
  /** Baseline. */
  y: number;
  text: string;
  font: FontSpec;
  fill: string;
  alpha?: number;
  /** Measured advance, so other renderers can match it. */
  w: number;
}

export interface ImagePrim {
  k: 'image';
  /** Key into the loaded resources. */
  source: string;
  /** Where the full, uncropped picture goes. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GroupPrim {
  k: 'group';
  children: Prim[];
  alpha?: number;
  /** Applied in this order: translate, rotate around a point, scale. */
  move?: [number, number];
  rotate?: [deg: number, cx: number, cy: number];
  scale?: [number, number];
  clip?: { x: number; y: number; w: number; h: number; r: number };
}

export interface GridPrim {
  k: 'grid';
  type: Exclude<GridType, 'blank'>;
  size: number;
  color: string;
  area: Rect;
}

export type Prim = RectPrim | PathPrim | TextPrim | ImagePrim | GroupPrim | GridPrim;

export const group = (children: Prim[], rest: Omit<GroupPrim, 'k' | 'children'> = {}): GroupPrim => ({ k: 'group', children, ...rest });
