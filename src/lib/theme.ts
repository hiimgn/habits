import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ResolvedTheme, ThemeMode } from '@/types/habit';

export const THEME_MODE_STORAGE_KEY = 'habits_theme_mode_v1';

export interface SystemBarColors {
  readonly backgroundColor: string;
  readonly isLight: boolean;
}

interface SystemBarsPluginInterface {
  setTheme(options: {
    mode: ThemeMode;
    resolvedTheme: ResolvedTheme;
    backgroundColor: string;
  }): Promise<void>;
  getSystemTheme(): Promise<{ theme: ResolvedTheme }>;
  addListener(
    eventName: 'systemThemeChange',
    listenerFunc: (event: { theme: ResolvedTheme }) => void,
  ): Promise<PluginListenerHandle>;
}

const SystemBars = registerPlugin<SystemBarsPluginInterface>('HabitsSystemBars');

export function normalizeThemeMode(value: unknown): ThemeMode {
  if (value === 'light' || value === 'system' || value === 'dark') {
    return value;
  }
  if (value === 'oled') {
    return 'dark';
  }
  return 'system';
}

export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

export function getThemeSystemBarColors(resolved: ResolvedTheme): SystemBarColors {
  if (resolved === 'light') {
    return { backgroundColor: '#ffffff', isLight: true };
  }
  return { backgroundColor: '#0a0a0a', isLight: false };
}

export function loadCachedThemeMode(fallback: ThemeMode = 'system'): ThemeMode {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(THEME_MODE_STORAGE_KEY);
    if (!raw) return fallback;
    return normalizeThemeMode(raw);
  } catch {
    return fallback;
  }
}

export function saveCachedThemeMode(mode: ThemeMode): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore private mode / storage quota errors.
  }
}

export function getBrowserSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function isAndroidNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Subscribe to OS light/dark changes across both Web (`matchMedia`) and Capacitor Android
 * (native `HabitsSystemBars` `systemThemeChange` event + initial `getSystemTheme()` query).
 */
export function subscribeSystemTheme(onChange: (prefersDark: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let disposed = false;
  const cleanups: Array<() => void> = [];

  if (typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (!disposed) onChange(event.matches);
    };
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleMediaChange);
      cleanups.push(() => media.removeEventListener('change', handleMediaChange));
    } else if (typeof media.addListener === 'function') {
      media.addListener(handleMediaChange);
      cleanups.push(() => media.removeListener(handleMediaChange));
    }
  }

  if (isAndroidNative()) {
    void SystemBars.getSystemTheme()
      .then((res) => {
        if (!disposed && (res.theme === 'dark' || res.theme === 'light')) {
          onChange(res.theme === 'dark');
        }
      })
      .catch(() => {
        // Fallback to matchMedia if native plugin is unavailable.
      });

    let listenerHandle: PluginListenerHandle | null = null;
    void SystemBars.addListener('systemThemeChange', (event) => {
      if (!disposed && (event.theme === 'dark' || event.theme === 'light')) {
        onChange(event.theme === 'dark');
      }
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          listenerHandle = handle;
        }
      })
      .catch(() => {
        // Ignore if native listener registration fails.
      });

    cleanups.push(() => {
      if (listenerHandle) {
        void listenerHandle.remove();
        listenerHandle = null;
      }
    });
  }

  return () => {
    disposed = true;
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors.
      }
    }
  };
}

/**
 * Applies the resolved Light/Dark theme to the document, browser theme-color meta tag,
 * local anti-flash cache, and native Android status + navigation bars.
 */
export function applyThemeToEnvironment(resolved: ResolvedTheme, mode: ThemeMode): void {
  saveCachedThemeMode(mode);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;

    const fallbackBg = getThemeSystemBarColors(resolved).backgroundColor;
    const computedBg =
      typeof getComputedStyle === 'function'
        ? getComputedStyle(root).getPropertyValue('--bg-app').trim()
        : '';
    const effectiveBg = computedBg || fallbackBg;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', effectiveBg);
    }

    if (isAndroidNative()) {
      void SystemBars.setTheme({
        mode,
        resolvedTheme: resolved,
        backgroundColor: effectiveBg,
      }).catch(() => {
        // Ignore if running in an older APK binary without SystemBars plugin.
      });
    }
  }
}
