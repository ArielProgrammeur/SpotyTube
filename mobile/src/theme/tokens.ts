
import { colors } from './colors';
import { typography } from './typography';
import { spacing } from './spacing';
import { radius } from './radius';

export const theme = {
  colors,
  typography,
  spacing,
  radius,
} as const;

export type AppTheme = typeof theme;
