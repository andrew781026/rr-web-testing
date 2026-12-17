import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // 部署在子路徑（如 /storefront/）時，建置前設定 VITE_BASE（Dockerfile 的 BASE build arg）
  base: process.env.VITE_BASE || '/',
  plugins: [vue()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
