/**
 * Color tokens matching the Das Auto Spa web app (globals.css).
 * Used by provider screens and components that haven't migrated to NativeWind.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#030213',
    background: '#ffffff',
    backgroundElement: '#f3f3f5',
    backgroundSelected: '#ececf0',
    textSecondary: '#717182',
  },
  dark: {
    text: '#e2e2e2',
    background: '#232323',
    backgroundElement: '#2b2b2b',
    backgroundSelected: '#3a3a3a',
    textSecondary: '#b8b8b8',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
