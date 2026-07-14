import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useAppSelector } from '../../store/hooks';
import { colors } from '../../theme/colors';

const ThemeContext = createContext({
  isDark: false,
  colors: colors.light,
});

export function useTheme() {
  return useContext(ThemeContext);
}

export default function ThemeProvider({ children }) {
  const systemScheme = useColorScheme();
  const themeMode = useAppSelector((state) => state.ui.themeMode);

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');

  const value = useMemo(
    () => ({
      isDark,
      colors: isDark ? colors.dark : colors.light,
    }),
    [isDark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
