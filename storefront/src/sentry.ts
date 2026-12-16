import * as Sentry from '@sentry/vue'
import type { App } from 'vue'
import type { Router } from 'vue-router'

/** DSN 依序取：建置時的 VITE_SENTRY_DSN > 本機的 mock-sentry（project 2，與華容道的 1 區分）。 */
const DSN = import.meta.env.VITE_SENTRY_DSN || 'http://public@localhost:3001/2'

export function initSentry(app: App, router: Router) {
  Sentry.init({
    app,
    dsn: DSN,
    environment: 'storefront-dev',
    maxBreadcrumbs: 100,
    // 測試用：每次載入都記錄 pageload / navigation（含 Web Vitals）與完整 Session Replay
    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 1.0,
    replaysOnErrorSampleRate: 1.0,
    integrations: [
      // ui.click breadcrumbs 會寫成 button[data-sentry-id="add-to-cart"]
      Sentry.breadcrumbsIntegration({ dom: { serializeAttribute: ['data-sentry-id'] } }),
      Sentry.browserTracingIntegration({ router }),
      // 假資料沒有個資，關閉遮罩讓 replay 看得到商品與金額
      Sentry.replayIntegration({ maskAllText: false, blockAllMedia: false }),
    ],
  })
}

/** 同時記成 breadcrumb 與結構化日誌（Sentry Logs）。參數與 Sentry.addBreadcrumb 相同。 */
export function record(crumb: { category: string; message: string; level?: 'info' | 'warning'; data?: Record<string, unknown> }) {
  Sentry.addBreadcrumb(crumb)
  const attributes = Object.fromEntries(
    Object.entries(crumb.data ?? {}).map(([k, v]) => [k, typeof v === 'object' && v !== null ? JSON.stringify(v) : v]),
  )
  const log = crumb.level === 'warning' ? Sentry.logger.warn : Sentry.logger.info
  log(crumb.message, { category: crumb.category, ...attributes })
}

export { Sentry }
