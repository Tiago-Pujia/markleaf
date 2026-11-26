import type { FontFamily, ThemeMode } from './types';

export const THEME_STORAGE_KEY = 'markleaf-theme';
export const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';
export const FONT_FAMILY_STORAGE_KEY = 'markleaf-font-family';
export const FONT_SIZE_STORAGE_KEY = 'markleaf-font-size';
export const DOC_WIDTH_STORAGE_KEY = 'markleaf-doc-width';
export const GLASS_OPACITY_STORAGE_KEY = 'markleaf-glass-opacity';

export function resolveEffectiveDark(theme: ThemeMode): boolean {
  if (theme === 'dark' || theme === 'glass-dark') return true;
  if (theme === 'light' || theme === 'glass-light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function isGlassTheme(theme: ThemeMode): boolean {
  return theme === 'glass-dark' || theme === 'glass-light';
}

function toMetaColorScheme(theme: ThemeMode): 'light dark' | 'light' | 'dark' {
  if (theme === 'dark') return 'dark';
  // Keep root meta/color-scheme light during glass-dark so WebKitGTK preserves an alpha-transparent canvas;
  // inner controls opt into color-scheme: dark via CSS on .app-shell and #appearance-popover.
  if (theme === 'light' || theme === 'glass-light' || theme === 'glass-dark') return 'light';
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
  docWidth: number,
  glassOpacity: number,
  persist = true,
): void {
  const root = document.documentElement;
  root.setAttribute('data-font', fontFamily);
  root.style.setProperty('--doc-font-size', `${fontSize}px`);
  root.style.setProperty('--doc-max-width', `${docWidth}px`);

  const alpha = Math.max(0.35, Math.min(0.95, glassOpacity / 100));
  const chromeAlpha = Math.max(0.25, alpha - 0.1);
  root.style.setProperty('--glass-alpha', alpha.toFixed(2));
  root.style.setProperty('--glass-chrome-alpha', chromeAlpha.toFixed(2));

  if (persist) {
    try {
      localStorage.setItem(FONT_FAMILY_STORAGE_KEY, fontFamily);
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(fontSize));
      localStorage.setItem(DOC_WIDTH_STORAGE_KEY, String(docWidth));
      localStorage.setItem(GLASS_OPACITY_STORAGE_KEY, String(glassOpacity));
    } catch {
      // Ignore storage errors.
    }
  }
}

export function loadStoredTypography(): {
  fontFamily: FontFamily;
  fontSize: number;
  docWidth: number;
  glassOpacity: number;
} {
  try {
    const rawFamily = localStorage.getItem(FONT_FAMILY_STORAGE_KEY);
    const fontFamily: FontFamily =
      rawFamily === 'serif' || rawFamily === 'mono' ? rawFamily : 'sans';

    const rawSize = Number(localStorage.getItem(FONT_SIZE_STORAGE_KEY));
    const fontSize = Number.isFinite(rawSize) && rawSize >= 13 && rawSize <= 22 ? rawSize : 16;

    const rawWidth = Number(localStorage.getItem(DOC_WIDTH_STORAGE_KEY));
    const legacyWide = localStorage.getItem('markleaf-wide-width') === '1';
    const docWidth =
      Number.isFinite(rawWidth) && rawWidth >= 580 && rawWidth <= 1280
        ? rawWidth
        : legacyWide
          ? 980
          : 760;

    const rawOpacity = Number(localStorage.getItem(GLASS_OPACITY_STORAGE_KEY));
    const glassOpacity =
      Number.isFinite(rawOpacity) && rawOpacity >= 35 && rawOpacity <= 95 ? rawOpacity : 62;

    return { fontFamily, fontSize, docWidth, glassOpacity };
  } catch {
    return { fontFamily: 'sans', fontSize: 16, docWidth: 760, glassOpacity: 62 };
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
