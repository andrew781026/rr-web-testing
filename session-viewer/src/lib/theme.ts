export type ThemeMode = 'auto' | 'light' | 'dark'

export const THEME_KEY = 'session-viewer:theme'
export const THEME_LABEL: Record<ThemeMode, string> = { auto: '自動', light: '淺色', dark: '深色' }

/** 自動 → 淺色 → 深色 → 自動 */
export function nextTheme(mode: ThemeMode): ThemeMode {
  return mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto'
}

/** 讀取記住的配色；storage 不能用（隱私模式等）或值不對時回到自動 */
export function loadTheme(storage: Pick<Storage, 'getItem'> | undefined): ThemeMode {
  try {
    const v = storage?.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' || v === 'auto' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export function saveTheme(storage: Pick<Storage, 'setItem'> | undefined, mode: ThemeMode): void {
  try {
    storage?.setItem(THEME_KEY, mode)
  } catch {
    /* 存不了就只在這次瀏覽有效 */
  }
}

/** 套到 <html data-theme>：自動時移除屬性，交給 prefers-color-scheme */
export function applyTheme(root: HTMLElement, mode: ThemeMode): void {
  if (mode === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', mode)
}
