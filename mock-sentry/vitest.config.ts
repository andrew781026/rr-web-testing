import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Unit, API and component tests (npm test). Server tests run in node; component tests opt into
// happy-dom with a `// @vitest-environment happy-dom` comment. The smoke test (npm run test:smoke)
// needs a build first, so it is excluded here.
export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['tests/**/*.test.{js,ts}'],
    exclude: ['tests/smoke/**'],
    environment: 'node',
  },
})
