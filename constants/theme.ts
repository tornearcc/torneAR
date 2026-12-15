/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const palette = {
  primary: '#50D675',
  primaryContainer: '#1DB954',
  primaryFixed: '#72FE8F',
  inversePrimary: '#006E2D',
  surfaceLowest: '#0E0E0E',
  surface: '#141414',
  surfaceLow: '#1C1C1C',
  surfaceContainer: '#1C1C1C',
  surfaceHigh: '#282828',
  surfaceVariant: '#303030',
  surfaceBright: '#3A3A3A',
  onSurface: '#F2F2F2',
  onSurfaceVariant: '#A0AEA3',
  outline: '#869585',
  outlineVariant: '#303030',
  secondary: '#8CCDFF',
  secondaryContainer: '#2899D8',
  tertiary: '#FABD32',
  tertiaryContainer: '#CF9800',
  error: '#FFB4AB',
  errorContainer: '#93000A',
};

export const Colors = {
  light: {
    text: '#101312',
    background: '#F4F7F3',
    tint: palette.primaryContainer,
    icon: '#3C4A42',
    tabIconDefault: '#6F7A74',
    tabIconSelected: palette.primaryContainer,
    card: '#FFFFFF',
    border: '#D7E0D8',
    success: palette.primary,
    warning: palette.tertiary,
    danger: palette.errorContainer,
    info: palette.secondaryContainer,
  },
  dark: {
    text: palette.onSurface,
    background: palette.surface,
    tint: palette.primary,
    icon: palette.onSurfaceVariant,
    tabIconDefault: '#A0AEA3', // gris claro de los textos secundarios (rediseño de Juani)
    tabIconSelected: palette.primary,
    card: palette.surfaceLow,
    border: palette.outlineVariant,
    success: palette.primary,
    warning: palette.tertiary,
    danger: palette.error,
    info: palette.secondary,
    primaryContainer: palette.primaryContainer,
    primaryFixed: palette.primaryFixed,
    surfaceContainer: palette.surfaceContainer,
    surfaceHigh: palette.surfaceHigh,
    surfaceVariant: palette.surfaceVariant,
    surfaceBright: palette.surfaceBright,
    surfaceLowest: palette.surfaceLowest,
    inversePrimary: palette.inversePrimary,
    outline: palette.outline,
    secondaryContainer: palette.secondaryContainer,
    tertiaryContainer: palette.tertiaryContainer,
    errorContainer: palette.errorContainer,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'Inter_500Medium',
    sansBold: 'Inter_700Bold',
    sansBlack: 'Inter_900Black',
    display: 'BarlowCondensed_700Bold',
    displayBlack: 'BarlowCondensed_800ExtraBold',
    epic: 'Epilogue_700Bold',
    mono: 'Inter_500Medium',
  },
  default: {
    sans: 'Inter_500Medium',
    sansBold: 'Inter_700Bold',
    sansBlack: 'Inter_900Black',
    display: 'BarlowCondensed_700Bold',
    displayBlack: 'BarlowCondensed_800ExtraBold',
    epic: 'Epilogue_700Bold',
    mono: 'Inter_500Medium',
  },
  web: {
    sans: 'Inter_500Medium',
    sansBold: 'Inter_700Bold',
    sansBlack: 'Inter_900Black',
    display: 'BarlowCondensed_700Bold',
    displayBlack: 'BarlowCondensed_800ExtraBold',
    epic: 'Epilogue_700Bold',
    mono: 'Inter_500Medium',
  },
});
