import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { darkPalette, lightPalette, type Palette } from '@/theme/colors';
import type { ThemeMode } from '@/types';
import { useAuth } from './AuthContext';

interface ThemeState {
  colors: Palette;
  mode: ThemeMode;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeState>({ colors: lightPalette, mode: 'light', isDark: false });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const system = useColorScheme();
  const mode: ThemeMode = profile?.theme ?? 'light';
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const value = useMemo(
    () => ({ colors: isDark ? darkPalette : lightPalette, mode, isDark }),
    [isDark, mode],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

/** Memoised style factory bound to the current palette. */
export function useStyles<T>(factory: (c: Palette) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [colors, factory]);
}
