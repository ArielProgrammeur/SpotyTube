
import type { TextStyle } from 'react-native';

export const fontFamilies = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
} as const;

export const typography = {
  display: {
    fontFamily: fontFamilies.bold,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: -1.2,
  },
  heading1: {
    fontFamily: fontFamilies.bold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.8,
  },
  heading2: {
    fontFamily: fontFamilies.semibold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  heading3: {
    fontFamily: fontFamilies.semibold,
    fontSize: 20,
    lineHeight: 28,
  },
  title: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    lineHeight: 24,
  },
  body: {
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 23,
  },
  bodySmall: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 20,
  },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  caption: {
    fontFamily: fontFamilies.regular,
    fontSize: 11,
    lineHeight: 16,
  },
  button: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 20,
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyToken = keyof typeof typography;
