import * as Sentry from '@sentry/vue'
import type { App } from 'vue'

/** 預設送到本機的 mock-sentry；可用 VITE_SENTRY_DSN 覆寫。 */
const DSN = import.meta.env.VITE_SENTRY_DSN ?? 'http://public@localhost:3001/1'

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

export { Sentry }
