import type { Breadcrumb } from '../stores/events'

const UI_ACTIONS: Record<string, string> = { 'ui.click': '點擊', 'ui.input': '輸入', 'ui.keypress': '輸入' }

/**
 * For DOM breadcrumbs serialized with `serializeAttribute: ['data-sentry-id']`, return the id of the
 * target element. The SDK builds the selector from the target upward, so the target is the last match.
 */
export function sentryId(b: Breadcrumb) {
  if (!b.category?.startsWith('ui.') || !b.message) return null
  const ids = [...b.message.matchAll(/data-sentry-id="([^"]*)"/g)]
  return ids.at(-1)?.[1] ?? null
}

/** The most useful one-line description for a breadcrumb. */
export function describe(b: Breadcrumb) {
  const id = sentryId(b)
  if (id) return `${UI_ACTIONS[b.category!] ?? b.category} ${id}`
  if (b.message) return b.message
  const d = b.data ?? {}
  if (d.method && d.url) return `${d.method} ${d.url}${d.status_code ? ` [${d.status_code}]` : ''}`
  if (d.from !== undefined && d.to !== undefined) return `${d.from} → ${d.to}`
  return ''
}

/** Extra detail shown beside the description: the clicked element, or the breadcrumb's data. */
export function detail(b: Breadcrumb) {
  if (sentryId(b)) return b.message ?? ''
  if (!b.data) return ''
  return Object.entries(b.data)
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' ')
}

export const isWarning = (level: string) => ['warning', 'warn', 'error', 'fatal'].includes(level)

/** Filter groups for the breadcrumb chips; a breadcrumb belongs to the first that matches. */
export const CRUMB_GROUPS: { id: string; label: string; test: (b: Breadcrumb) => boolean }[] = [
  { id: 'ui', label: '點擊與輸入', test: (b) => !!b.category?.startsWith('ui.') },
  { id: 'nav', label: '換頁', test: (b) => b.category === 'navigation' },
  { id: 'http', label: '網路請求', test: (b) => b.category === 'fetch' || b.category === 'xhr' },
  { id: 'console', label: 'Console', test: (b) => b.category === 'console' },
  { id: 'app', label: '應用程式', test: () => true },
]

export const groupOf = (b: Breadcrumb) => CRUMB_GROUPS.find((g) => g.test(b))!.id
