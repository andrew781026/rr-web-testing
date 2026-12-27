import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // 部署在子路徑（如 /storefront/）時，建置前設定 VITE_BASE（Dockerfile 的 BASE build arg）
  base: process.env.VITE_BASE || '/',
  plugins: [vue()],
  // 產生 .map 並在 bundle 末尾留下 sourceMappingURL，讓 mock-sentry 能把 stack frame 換回原始碼位置
  // （原始碼本來就在公開 repo，公開 .map 沒有額外洩漏；代價是 dist 多出 .map 檔）
  build: { sourcemap: true },
  // 5173 is mock-sentry's viewer, 5174 is huarongdao
  server: { port: 5175 },
})
