import type { ShapeKind } from './pageDoc';

// What the pointer does on the page: write and move things, or draw.
export type Tool = { k: 'type' } | { k: 'laser' } | { k: 'lasso' } | { k: 'eraser' } | { k: 'pen' | 'marker'; c: string; s: number } | { k: 'shape'; f: ShapeKind; c: string; s: number };
// Ink is kept by name, so a dark stroke is light on a dark page (notebook.css). No red or green: they mean wrong and right.
export const INKS = [
  { k: 'ink', label: 'Black' }, { k: 'blue', label: 'Blue' }, { k: 'plum', label: 'Purple' }, { k: 'amber', label: 'Orange' }, { k: 'rose', label: 'Pink' }, { k: 'grey', label: 'Grey' },
] as const;
export const MARKERS = [{ k: 'yellow', label: 'Yellow' }, { k: 'sky', label: 'Light blue' }, { k: 'pink', label: 'Light pink' }, { k: 'mint', label: 'Mint' }] as const;
export const inkColour = (k: string) => `var(--cnb-${/^[a-z]+$/.test(k) ? k : 'ink'})`;
export const PEN_SIZES = [{ s: 2, label: 'Thin' }, { s: 3.5, label: 'Medium' }, { s: 6, label: 'Thick' }];
export const MARKER_SIZES = [{ s: 12, label: 'Thin' }, { s: 20, label: 'Medium' }, { s: 32, label: 'Thick' }];
export const isDrawing = (t: Tool) => t.k !== 'type' && t.k !== 'laser' && t.k !== 'lasso';
export const inkName = (k: string) => ([...INKS, ...MARKERS].find((c) => c.k === k)?.label ?? 'Black').toLowerCase();
