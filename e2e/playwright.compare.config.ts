import { defineConfig, devices } from '@playwright/test'

import base, { appServers } from './playwright.config'

// Captures the same mock-sentry pages before and after a UI change, for side-by-side review.
// Run: COMPARE_LABEL=before npm run compare  (default label: after) → compare/shots/<label>/*.png
export default defineConfig({
  ...base,
  // session-viewer 與截圖無關（base 分支也還沒有它），不啟動
  webServer: appServers,
  testDir: './compare',
  retries: 0,
  reporter: 'list',
  timeout: 120_000,
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    },
  ],
})
