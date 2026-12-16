import { useEffect, useState } from 'react';
import {
  applyThemeToEnvironment,
  getBrowserSystemPrefersDark,
  resolveTheme,
  subscribeSystemTheme,
} from '@/lib/theme';
import type { ThemeMode } from '@/types/habit';

/**
 * Tracks the OS dark/light preference live (Web matchMedia + Capacitor Android uiMode)
 * and applies the resolved theme to the document, the theme-color meta tag and the
 * Android status/navigation bars.
 */
export function useAppTheme(theme: ThemeMode) {
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getBrowserSystemPrefersDark(),
  );

  useEffect(() => {
    return subscribeSystemTheme((prefersDark) => {
      setSystemPrefersDark(prefersDark);
    });
  }, []);

  const resolvedTheme = resolveTheme(theme, systemPrefersDark);

  useEffect(() => {
    applyThemeToEnvironment(resolvedTheme, theme);
  }, [resolvedTheme, theme]);

  return { resolvedTheme };
}
