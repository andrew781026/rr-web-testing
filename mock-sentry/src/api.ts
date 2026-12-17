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
