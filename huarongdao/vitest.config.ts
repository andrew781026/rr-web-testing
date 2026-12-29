import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// 元件測試（npm test）；smoke test 需要先 build，所以排除在外（npm run test:smoke）。
export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/smoke/**'],
    environment: 'happy-dom',
  },
})
