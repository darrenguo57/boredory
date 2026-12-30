export interface Palette {
  dark: boolean;
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  accent2: string;
  accentSoft: string;
}

export function getTheme(): 'light' | 'dark' {
  const attr = document.documentElement.dataset.theme;
  if (attr === 'dark' || attr === 'light') return attr;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let cacheKey = '';
let cache: Palette | null = null;

/** Theme aware palette for canvas games. Cached per (theme, accent). */
export function palette(accent = '#0a84ff'): Palette {
  const theme = getTheme();
  const key = theme + '|' + accent;
  if (cache && cacheKey === key) return cache;
  const dark = theme === 'dark';
  cache = {
    dark,
    bg: dark ? '#000000' : '#ffffff',
    surface: dark ? '#1d1d1f' : '#f5f5f7',
    surface2: dark ? '#2c2c2e' : '#e8e8ed',
    text: dark ? '#f5f5f7' : '#1d1d1f',
    muted: dark ? '#98989d' : '#6e6e73',
    line: dark ? '#3a3a3c' : '#d2d2d7',
    accent,
    accent2: dark ? '#64d2ff' : '#0a84ff',
    accentSoft: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
  };
  cacheKey = key;
  return cache;
}
