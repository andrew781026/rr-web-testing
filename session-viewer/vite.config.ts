import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // 部署在子路徑（如 /session-viewer/）時，建置前設定 VITE_BASE
  base: process.env.VITE_BASE || '/',
  plugins: [vue()],
  // 5173 mock-sentry、5174 huarongdao、5175 storefront
  server: { port: 5176 },
  preview: { port: 4176 },
})
