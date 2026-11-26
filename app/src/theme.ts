import type { FontFamily, ThemeMode } from './types';

export const THEME_STORAGE_KEY = 'markleaf-theme';
export const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';
export const FONT_FAMILY_STORAGE_KEY = 'markleaf-font-family';
export const FONT_SIZE_STORAGE_KEY = 'markleaf-font-size';
export const WIDE_WIDTH_STORAGE_KEY = 'markleaf-wide-width';

export function resolveEffectiveDark(theme: ThemeMode): boolean {
  if (theme === 'dark' || theme === 'glass-dark') return true;
  if (theme === 'light' || theme === 'glass-light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function toMetaColorScheme(theme: ThemeMode): 'light dark' | 'light' | 'dark' {
  if (theme === 'dark' || theme === 'glass-dark') return 'dark';
  if (theme === 'light' || theme === 'glass-light') return 'light';
  return 'light dark';
}

export function applyTheme(theme: ThemeMode, persist = true): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const scheme = toMetaColorScheme(theme);
  if (meta) {
    meta.content = scheme;
  }

  if (theme === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }

  if (persist) {
    try {
      if (theme === 'system') {
        localStorage.removeItem(THEME_STORAGE_KEY);
        localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
      } else {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
        localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, scheme);
      }
    } catch {
      // Ignore storage errors if blocked.
    }
  }
}

export function loadStoredTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (
      raw === 'system' ||
      raw === 'light' ||
      raw === 'dark' ||
      raw === 'glass-dark' ||
      raw === 'glass-light'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage errors.
  }
  return 'system';
}

export function applyTypography(
  fontFamily: FontFamily,
  fontSize: number,
  wideWidth: boolean,
  persist = true,
): void {
  const root = document.documentElement;
  root.setAttribute('data-font', fontFamily);
  root.style.setProperty('--doc-font-size', `${fontSize}px`);
  root.style.setProperty('--doc-max-width', wideWidth ? '980px' : '760px');

  if (persist) {
    try {
      localStorage.setItem(FONT_FAMILY_STORAGE_KEY, fontFamily);
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(fontSize));
      localStorage.setItem(WIDE_WIDTH_STORAGE_KEY, wideWidth ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
  }
}

export function loadStoredTypography(): {
  fontFamily: FontFamily;
  fontSize: number;
  wideWidth: boolean;
} {
  try {
    const rawFamily = localStorage.getItem(FONT_FAMILY_STORAGE_KEY);
    const fontFamily: FontFamily =
      rawFamily === 'serif' || rawFamily === 'mono' ? rawFamily : 'sans';
    const rawSize = Number(localStorage.getItem(FONT_SIZE_STORAGE_KEY));
    const fontSize = Number.isFinite(rawSize) && rawSize >= 13 && rawSize <= 22 ? rawSize : 16;
    const wideWidth = localStorage.getItem(WIDE_WIDTH_STORAGE_KEY) === '1';
    return { fontFamily, fontSize, wideWidth };
  } catch {
    return { fontFamily: 'sans', fontSize: 16, wideWidth: false };
  }
}

export function watchSystemColorScheme(onChange: () => void): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onMediaChange = () => onChange();
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === THEME_STORAGE_KEY || ev.key === COLOR_SCHEME_STORAGE_KEY) {
      applyTheme(loadStoredTheme(), false);
      onChange();
    }
  };

  media.addEventListener('change', onMediaChange);
  window.addEventListener('storage', onStorage);
  return () => {
    media.removeEventListener('change', onMediaChange);
    window.removeEventListener('storage', onStorage);
  };
}
