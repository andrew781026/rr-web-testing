import { defineConfig, devices } from '@playwright/test'

import {
  HUARONGDAO,
  HUARONGDAO_PORT,
  MOCK_SENTRY_CLIENT_PORT,
  MOCK_SENTRY_PORT,
  MOCK_SENTRY_UI,
  SESSION_VIEWER,
  SESSION_VIEWER_PORT,
  STOREFRONT,
  STOREFRONT_PORT,
} from './urls'

/**
 * `npm run dev -- --port <p> --strictPort`：埠號一律由 urls.ts 決定，被佔用時 Vite 直接失敗，
 * 不會悄悄換到下一個埠（那樣 url 檢查會等不到，或連到別的程式）。
 */
const viteDev = (port: number) => `npm run dev -- --port ${port} --strictPort`

/** mock-sentry 與兩個示範網站（compare／screens 也用這組） */
export const appServers = [
  {
    // Vite (MOCK_SENTRY_CLIENT_PORT, 5173 by default) + Express (MOCK_SENTRY_PORT, 3001 by default);
    // the proxied health check only passes once both are up. Express listens on PORT (the Vite /api
    // proxy follows it). It runs without `node --watch`, which would keep waiting after EADDRINUSE,
    // and --kill-others-on-fail stops Vite too, so a busy port fails the run instead of the proxy
    // silently reaching someone else's server.
    command: `npx concurrently --kill-others-on-fail "node server/index.js" "npm run dev:client -- --port ${MOCK_SENTRY_CLIENT_PORT} --strictPort"`,
    cwd: '../mock-sentry',
    url: `${MOCK_SENTRY_UI}/api/health`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(MOCK_SENTRY_PORT) },
  },
  {
    command: viteDev(HUARONGDAO_PORT),
    cwd: '../huarongdao',
    url: HUARONGDAO,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SENTRY_DSN: `http://public@localhost:${MOCK_SENTRY_PORT}/1` },
  },
  {
    command: viteDev(STOREFRONT_PORT),
    cwd: '../storefront',
    url: STOREFRONT,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SENTRY_DSN: `http://public@localhost:${MOCK_SENTRY_PORT}/2` },
  },
]

/** Session 紀錄檢視器：不接 mock-sentry，只讀 session.json；只有 npm test 需要 */
export const sessionViewerServer = {
  command: viteDev(SESSION_VIEWER_PORT),
  cwd: '../session-viewer',
  url: SESSION_VIEWER,
  reuseExistingServer: !process.env.CI,
}

export default defineConfig({
  testDir: './tests',
  // mock-sentry keeps events in one shared in-memory store, so tests run one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // summary-reporter writes summary/ (descriptions + screenshots) for the CI run summary
  reporter: [['list'], ['html', { open: 'never' }], ['./summary-reporter.ts']],
  use: {
    trace: 'retain-on-failure',
    // every test keeps its final screen (plus the `snap()` checkpoints), so passing runs can be reviewed too
    screenshot: 'on',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [...appServers, sessionViewerServer],
})
