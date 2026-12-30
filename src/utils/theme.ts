export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'cucuber_theme_v1';
export const DEFAULT_THEME: AppTheme = 'light';

export function loadSavedTheme(): AppTheme {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_THEME;
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveThemePreference(theme: AppTheme): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';
  root.style.backgroundColor = isDark ? '#051424' : '#f8fafc';
}
