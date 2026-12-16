import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  // 5173 is mock-sentry's viewer, 5174 is huarongdao
  server: { port: 5175 },
})
