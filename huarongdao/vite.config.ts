import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  // 5173 is used by mock-sentry's viewer
  server: { port: 5174 },
})
