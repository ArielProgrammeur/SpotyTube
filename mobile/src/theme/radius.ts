export const radius = {
  none: 0,
  small: 8,
  medium: 12,
  large: 16,
  extraLarge: 24,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radius;
