/** 部署在子路徑時（Vite base），API 與匯出連結都要帶上同樣的前綴。 */
export const withBase = (path: string) => import.meta.env.BASE_URL.replace(/\/$/, '') + path

/** Fetch JSON from the mock-sentry API; 204 responses resolve to null. */
export async function api<T>(url: string, init?: RequestInit): Promise<T | null> {
  const res = await fetch(withBase(url), init)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.status === 204 ? null : ((await res.json()) as T)
}

/** Runs `fn`, tracking loading/error refs the way every store needs. */
export async function tracked<T>(
  state: { loading: { value: boolean }; error: { value: string | null } },
  fn: () => Promise<T>,
): Promise<T | null> {
  state.loading.value = true
  state.error.value = null
  try {
    return await fn()
  } catch (err) {
    state.error.value = (err as Error).message
    return null
  } finally {
    state.loading.value = false
  }
}

export function formatDuration(ms: number) {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${s % 60} 秒`
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString()
}

/** 11:14:01 */
export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour12: false })
}

/** 11:14:01.015 — breadcrumbs and logs happen within milliseconds of each other. */
export function formatTimeMs(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.toLocaleTimeString([], { hour12: false })}.${String(d.getMilliseconds()).padStart(3, '0')}`
}

/** 11:14 */
export function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit' })
}

/** Seconds relative to a reference moment, signed: "-0.742s", "0.000s". */
export function formatOffset(ms: number) {
  const s = ms / 1000
  return `${s > 0 ? '+' : s < 0 ? '-' : ''}${Math.abs(s).toFixed(3)}s`
}

/** mm:ss into a replay. */
export function formatPlayhead(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** The first 8 characters of an id, for labels ("44ef3595…"). */
export const shortId = (id: string) => (id.length > 8 ? `${id.slice(0, 8)}…` : id)
