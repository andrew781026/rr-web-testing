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
    integrations: [
      // ui.click breadcrumbs 會寫成 button[data-sentry-id="move-up"]，比 class 路徑好讀
      Sentry.breadcrumbsIntegration({ dom: { serializeAttribute: ['data-sentry-id'] } }),
    ],
  })
}

export { Sentry }
