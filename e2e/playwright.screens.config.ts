import { defineConfig, devices } from '@playwright/test'

import base, { appServers } from './playwright.config'

// Captures the screenshots used by the Remotion video (remotion/public/screens). Run: npm run screens
export default defineConfig({
  ...base,
  // session-viewer 與截圖無關（base 分支也還沒有它），不啟動
  webServer: appServers,
  testDir: './capture',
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
