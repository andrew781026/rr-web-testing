import { defineConfig, devices } from '@playwright/test'

import { HUARONGDAO, MOCK_SENTRY_PORT, MOCK_SENTRY_UI, SESSION_VIEWER, STOREFRONT } from './urls'

/** mock-sentry 與兩個示範網站（compare／screens 也用這組） */
export const appServers = [
  {
    // Vite (5173) + Express (MOCK_SENTRY_PORT, 3001 by default); the proxied health check only passes once both are up.
    command: 'npm run dev',
    cwd: '../mock-sentry',
    url: `${MOCK_SENTRY_UI}/api/health`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(MOCK_SENTRY_PORT) },
  },
  {
    command: 'npm run dev',
    cwd: '../huarongdao',
    url: HUARONGDAO,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SENTRY_DSN: `http://public@localhost:${MOCK_SENTRY_PORT}/1` },
  },
  {
    command: 'npm run dev',
    cwd: '../storefront',
    url: STOREFRONT,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SENTRY_DSN: `http://public@localhost:${MOCK_SENTRY_PORT}/2` },
  },
]

/** Session 紀錄檢視器：不接 mock-sentry，只讀 session.json；只有 npm test 需要 */
export const sessionViewerServer = {
  command: 'npm run dev',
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
