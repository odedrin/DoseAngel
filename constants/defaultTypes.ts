import type { StopwatchType } from '@/types/models';

/**
 * Peak height of every curve. Not user-editable: heights only mean something
 * relative to each other, and the app does not model dose size.
 */
export const PEAK_VALUE = 100;

/** Colour palette for user-created custom types */
export const TYPE_COLORS = [
  '#FF6B6B', '#FF8E53', '#FFEAA7', '#96CEB4',
  '#4ECDC4', '#45B7D1', '#6C5CE7', '#DDA0DD',
  '#F1948A', '#82E0AA', '#85C1E9', '#F7DC6F',
];

export const DEFAULT_TYPES: StopwatchType[] = [];
