/**
 * e2e 用到的各 dev server 埠號；預設值與各專案 `npm run dev` 相同，被其他程式佔用時用環境變數換掉：
 * - E2E_MOCK_SENTRY_PORT         mock-sentry 的 Express（接收端與 API，預設 3001）
 * - E2E_MOCK_SENTRY_CLIENT_PORT  mock-sentry 的 Vite 前端（預設 5173）
 * - E2E_HUARONGDAO_PORT          huarongdao（預設 5174）
 * - E2E_STOREFRONT_PORT          storefront（預設 5175）
 * - E2E_SESSION_VIEWER_PORT      session-viewer（預設 5176）
 */
function port(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} 必須是 1–65535 的整數埠號，收到 ${JSON.stringify(raw)}`)
  }
  return value
}

export const MOCK_SENTRY_PORT = port('E2E_MOCK_SENTRY_PORT', 3001)
export const MOCK_SENTRY_CLIENT_PORT = port('E2E_MOCK_SENTRY_CLIENT_PORT', 5173)
export const HUARONGDAO_PORT = port('E2E_HUARONGDAO_PORT', 5174)
export const STOREFRONT_PORT = port('E2E_STOREFRONT_PORT', 5175)
export const SESSION_VIEWER_PORT = port('E2E_SESSION_VIEWER_PORT', 5176)

export const MOCK_SENTRY_API = `http://localhost:${MOCK_SENTRY_PORT}`
export const MOCK_SENTRY_UI = `http://localhost:${MOCK_SENTRY_CLIENT_PORT}`
export const HUARONGDAO = `http://localhost:${HUARONGDAO_PORT}`
export const STOREFRONT = `http://localhost:${STOREFRONT_PORT}`
export const SESSION_VIEWER = `http://localhost:${SESSION_VIEWER_PORT}`
