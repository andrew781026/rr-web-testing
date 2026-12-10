import * as Sentry from '@sentry/vue'
import type { App } from 'vue'

declare global {
  interface Window {
    /** 由 public/config.js 提供；Docker 映像啟動時依 SENTRY_DSN 環境變數產生 */
    __HUARONGDAO_CONFIG__?: { sentryDsn?: string }
  }
}

/** DSN 依序取：執行期設定（Docker 的 SENTRY_DSN）> 建置時的 VITE_SENTRY_DSN > 本機的 mock-sentry。 */
const DSN =
  window.__HUARONGDAO_CONFIG__?.sentryDsn || import.meta.env.VITE_SENTRY_DSN || 'http://public@localhost:3001/1'

export function initSentry(app: App) {
  Sentry.init({
    app,
    dsn: DSN,
    environment: 'huarongdao-dev',
    maxBreadcrumbs: 100,
    // 測試用：每次載入都記錄 pageload（含 Web Vitals）與完整 Session Replay
    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 1.0,
    replaysOnErrorSampleRate: 1.0,
    integrations: [
      // ui.click breadcrumbs 會寫成 button[data-sentry-id="move-up"]，比 class 路徑好讀
      Sentry.breadcrumbsIntegration({ dom: { serializeAttribute: ['data-sentry-id'] } }),
      Sentry.browserTracingIntegration(),
      // 遊戲畫面沒有個資，關閉遮罩讓 replay 看得到棋子文字
      Sentry.replayIntegration({ maskAllText: false, blockAllMedia: false }),
    ],
  })
}

/**
 * 遊戲事件同時記成 breadcrumb（附在之後的錯誤上）與結構化日誌（Sentry Logs，在 mock-sentry 的「日誌」頁查看）。
 * 參數與 Sentry.addBreadcrumb 相同。
 */
export function record(crumb: { category: string; message: string; level?: 'info' | 'warning'; data?: Record<string, unknown> }) {
  Sentry.addBreadcrumb(crumb)
  // 日誌屬性只能是基本型別，物件（例如座標）轉成 JSON 字串
  const attributes = Object.fromEntries(
    Object.entries(crumb.data ?? {}).map(([k, v]) => [k, typeof v === 'object' && v !== null ? JSON.stringify(v) : v]),
  )
  const log = crumb.level === 'warning' ? Sentry.logger.warn : Sentry.logger.info
  log(crumb.message, { category: crumb.category, ...attributes })
}

export { Sentry }
