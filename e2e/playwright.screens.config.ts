import { defineConfig, devices } from '@playwright/test'

import base from './playwright.config'

// Captures the screenshots used by the Remotion video (remotion/public/screens). Run: npm run screens
export default defineConfig({
  ...base,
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
