import { create } from 'zustand';
import type { Id } from '@/types/model';

/** Cell being edited, shared between the table and the inspector. */
export const useTableFocus = create<{ id: Id | null; row: number; col: number }>(() => ({ id: null, row: 0, col: 0 }));
