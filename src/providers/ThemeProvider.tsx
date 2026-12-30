import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '@/lib/supabase';
import { queryClient } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/providers/AuthProvider';
import type { ThemePreference } from '@/types/database';

const STORAGE_KEY = 'folga:theme';

export type ResolvedTheme = 'light' | 'dark';

export interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function readStoredTheme(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return isThemePreference(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

function writeStoredTheme(theme: ThemePreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage write errors (e.g. restricted private mode).
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
  const isDark = resolved === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0D110E' : '#163300');
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState<ThemePreference>(() => readStoredTheme());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };

    media.addEventListener('change', handleChange);
    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    if (!user || !supabase) return;

    let cancelled = false;
    const userId = user.id;

    supabase
      .from('user_settings')
      .select('theme')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const remoteTheme = data.theme;
        if (isThemePreference(remoteTheme)) {
          setThemeState(remoteTheme);
          writeStoredTheme(remoteTheme);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const setTheme = useCallback(
    (next: ThemePreference) => {
      setThemeState(next);
      writeStoredTheme(next);

      if (!user || !supabase) return;

      const userId = user.id;
      const client = supabase;

      void client
        .from('user_settings')
        .update({ theme: next })
        .eq('user_id', userId)
        .select('user_id')
        .then(({ data, error }) => {
          if (error) {
            return;
          }
          if (data.length === 0) {
            void client
              .from('user_settings')
              .upsert(
                {
                  user_id: userId,
                  theme: next,
                },
                { onConflict: 'user_id' },
              )
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: queryKeys.userSettings(userId) });
              });
            return;
          }
          void queryClient.invalidateQueries({ queryKey: queryKeys.userSettings(userId) });
        });
    },
    [user],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
    }),
    [resolvedTheme, setTheme, theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme deve ser usado dentro de <ThemeProvider>.');
  }
  return ctx;
}
